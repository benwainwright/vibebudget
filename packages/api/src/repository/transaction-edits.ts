import type { IsoDate, Minor } from '@budget/core';
import { requireOnBooks } from './shared.ts';
import {
  type CreateTransactionInput,
  type Transaction,
  type UpdateTransactionInput,
  TRANSFER_CATEGORY_ID,
  TRANSFER_NEEDS_ACCOUNT,
  SPLIT_CATEGORY_ID,
  TRANSFER_PAYEE,
  TRANSFER_PAYEE_FIXED,
  type BulkEditInput,
  type BulkResult,
} from '@budget/core';
import * as schema from '../db/schema.ts';
import { id, type TransactionRow, toTransaction, STARTING_BALANCE_ID } from './shared.ts';
import { BadRequestError, NotFoundError } from '../errors.ts';
import { eq, and, sql } from 'drizzle-orm';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** Whether a change gives a transaction one category, which undoes any split. */
const isRecategorised = ({ categoryId, transferAccountId }: UpdateTransactionInput): boolean =>
  categoryId !== undefined || transferAccountId !== undefined;

/** Whether a change makes a transaction no longer a transfer. One spent by going into a pot is still a move to it, whatever its category. */
const asksToStopTransfer = ({ categoryId, transferAccountId }: UpdateTransactionInput): boolean =>
  transferAccountId === null || (categoryId !== undefined && categoryId !== TRANSFER_CATEGORY_ID);

/** Leaves out a transfer's payee, which is fixed. Sent back as it was, it isn't being changed. */
function withoutTransferPayee(current: TransactionRow, changes: UpdateTransactionInput): UpdateTransactionInput {
  const { payee, ...rest } = changes;
  const categoryId = changes.categoryId === undefined ? current.categoryId : changes.categoryId;
  const isTransfer = Boolean(changes.transferAccountId) || categoryId === TRANSFER_CATEGORY_ID;
  if (!isTransfer || payee === undefined) return changes;
  if (payee !== TRANSFER_PAYEE && payee !== current.payee) throw new BadRequestError(TRANSFER_PAYEE_FIXED);
  return rest;
}

/**
 * A category you choose stays, whatever rules and schedules say; choosing none hands it back to them.
 * A memo you type stays too; the edit form sends it even when it's unchanged. Clearing it hands it back.
 */
function chosenByHand(current: TransactionRow, changes: UpdateTransactionInput): Partial<TransactionRow> {
  const { categoryId, memo } = changes;
  const isRetyped = memo !== undefined && memo !== current.memo;
  return {
    ...(isRecategorised(changes) ? { categoryByHand: categoryId !== null } : {}),
    ...(isRetyped ? { memoByHand: memo !== '' } : {}),
  };
}

/** Adding, changing and deleting transactions. */
export class TransactionEditsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  async createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    const { transferAccountId, ...fields } = input;
    await this.repository.accounts.getAccount(fields.accountId);
    await this.repository.categories.requireCategory(fields.categoryId, true);
    // Checked before anything is saved, so a transfer that can't be made leaves nothing behind.
    if (transferAccountId) await this.repository.accounts.requireTransferAccount(fields.accountId, transferAccountId);
    const [row] = (await this.db
      .insert(schema.transactions)
      .values({
        id: id(),
        ...fields,
        categoryByHand: Boolean(fields.categoryId ?? transferAccountId),
        memoByHand: fields.memo !== '',
        source: 'manual',
      })
      .returning()) as [TransactionRow];
    if (!transferAccountId) return toTransaction(row);
    await this.repository.transfers.makeTransfer(row.id, transferAccountId);
    return this.repository.transactions.getTransaction(row.id);
  }

  async updateTransaction(transactionId: string, changes: UpdateTransactionInput): Promise<Transaction> {
    await this.repository.categories.requireCategory(changes.categoryId, true);
    const current = await this.repository.transactions.transactionRow(transactionId);
    await this.requireCanChange(current, changes);
    const { transferAccountId, ...fields } = withoutTransferPayee(current, changes);
    if (isRecategorised(changes)) await this.repository.splits.clearSplits(transactionId);
    else if (current.categoryId === SPLIT_CATEGORY_ID && fields.date !== undefined) await this.moveSplitTransfers(current.id, fields.date);
    const stopsTransfer = asksToStopTransfer(changes) && !(await this.repository.transfers.spentInPot(current));
    if (stopsTransfer) await this.repository.transfers.breakTransfer(current);
    await this.save(transactionId, { ...fields, ...chosenByHand(current, changes) });
    if (transferAccountId) await this.repository.transfers.makeTransfer(transactionId, transferAccountId);
    else if (!stopsTransfer) await this.updateOtherSide(current, fields);
    return this.repository.transactions.getTransaction(transactionId);
  }

  /** Checked before anything changes, so a change that can't be made leaves the transaction as it was. */
  private async requireCanChange(current: TransactionRow, changes: UpdateTransactionInput): Promise<void> {
    const { categoryId, transferAccountId, amount } = changes;
    if (categoryId === TRANSFER_CATEGORY_ID && !transferAccountId && current.transferAccountId === null) {
      throw new BadRequestError(TRANSFER_NEEDS_ACCOUNT);
    }
    if (transferAccountId) {
      requireOnBooks(current);
      await this.repository.accounts.requireTransferAccount(current.accountId, transferAccountId);
    }
    const changesAmount = amount !== undefined && amount !== current.amount;
    if (changesAmount && current.categoryId === SPLIT_CATEGORY_ID && !isRecategorised(changes)) {
      throw new BadRequestError('Undo the split before changing the amount, so the parts still add up.');
    }
  }

  private async save(transactionId: string, fields: Partial<TransactionRow>): Promise<void> {
    if (Object.keys(fields).length === 0) return;
    await this.db.update(schema.transactions).set(fields).where(eq(schema.transactions.id, transactionId));
  }

  /** The other sides this app made for a split's transfer parts follow its date. */
  private async moveSplitTransfers(transactionId: string, date: IsoDate): Promise<void> {
    await this.db
      .update(schema.transactions)
      .set({ date })
      .where(and(eq(schema.transactions.transferId, transactionId), eq(schema.transactions.madeForTransfer, true)));
  }

  /** A transfer's other side follows it, unless it's the bank's, or a split with a part that moves money here. */
  private async updateOtherSide(current: TransactionRow, { amount, date }: { amount?: Minor; date?: IsoDate }): Promise<void> {
    if (current.transferId === null || (amount === undefined && date === undefined)) return;
    await this.db
      .update(schema.transactions)
      .set({ amount: -(amount ?? current.amount), date: date ?? current.date })
      .where(
        and(
          eq(schema.transactions.id, current.transferId),
          eq(schema.transactions.source, 'manual'),
          sql`${schema.transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`,
        ),
      );
  }

  /**
   * Makes the same changes to many transactions, one at a time as each would
   * be edited by itself. One that can't take them, such as a transfer to its
   * own account, or one already gone with the other side of a transfer, is skipped.
   */
  async bulkEdit({ ids, addTags, removeTags, ...changes }: BulkEditInput): Promise<BulkResult> {
    // A category that isn't there is wrong for all of them.
    await this.repository.categories.requireCategory(changes.categoryId, true);
    return this.eachOf(ids, async (transactionId) => {
      const tags =
        addTags || removeTags
          ? (await this.repository.transactions.transactionRow(transactionId)).tags
              .filter((tag) => !removeTags?.includes(tag))
              .concat(addTags ?? [])
          : undefined;
      await this.updateTransaction(transactionId, { ...changes, ...(tags ? { tags: [...new Set(tags)] } : {}) });
    });
  }

  /** Deletes many transactions, as each would be deleted by itself. */
  async bulkDelete(ids: string[]): Promise<BulkResult> {
    return this.eachOf(ids, (transactionId) => this.deleteTransaction(transactionId));
  }

  private async eachOf(ids: string[], change: (id: string) => Promise<void>): Promise<BulkResult> {
    const result: BulkResult = { changed: 0, skipped: [] };
    for (const transactionId of new Set(ids)) {
      try {
        await change(transactionId);
        result.changed++;
      } catch (error) {
        if (!(error instanceof BadRequestError || error instanceof NotFoundError)) throw error;
        result.skipped.push({ id: transactionId, reason: error.message });
      }
    }
    return result;
  }

  /** Deletes a transaction. One from the bank is remembered, so syncing doesn't bring it back. */
  async deleteTransaction(transactionId: string): Promise<void> {
    const row = await this.repository.transactions.transactionRow(transactionId);
    await this.repository.transfers.breakTransfer(row);
    if (row.categoryId === SPLIT_CATEGORY_ID) await this.repository.splits.breakSplitTransfers(transactionId);
    // The starting balance is the app's own, made again whenever it's needed.
    if (row.importId !== null && row.importId !== STARTING_BALANCE_ID) {
      await this.db.insert(schema.deletedImports).values({ accountId: row.accountId, importId: row.importId }).onConflictDoNothing();
    }
    await this.db.delete(schema.transactions).where(eq(schema.transactions.id, transactionId));
  }

  /** Removes bank transactions with a payee, returning how many went. */
  async deleteImportedByPayee(accountId: string, payee: string): Promise<number> {
    const deleted = await this.db
      .delete(schema.transactions)
      .where(
        and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.source, 'bank'), eq(schema.transactions.payee, payee)),
      )
      .returning({ id: schema.transactions.id });
    return deleted.length;
  }
}
