import { requireOnBooks, createId, type TransactionRow, toTransaction, STARTING_BALANCE_ID } from './shared.ts';
import {
  BANK_KEEPS_TRANSACTIONS,
  BANK_SETS_AMOUNT_AND_DATE,
  pickDefined,
  type IsoDate,
  type Minor,
  type PossiblyUndefined,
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
  hasText,
  requirePresent,
} from '@budget/core';
import * as schema from '#src/db/schema.ts';
import { BadRequestError, NotFoundError } from '#src/errors.ts';
import { eq, and, isNull, sql } from 'drizzle-orm';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

const isRecategorised = ({ categoryId, transferAccountId }: UpdateTransactionInput): boolean =>
  categoryId !== undefined || transferAccountId !== undefined;

const shouldStopTransfer = ({ categoryId, transferAccountId }: UpdateTransactionInput): boolean =>
  transferAccountId === null || (categoryId !== undefined && categoryId !== TRANSFER_CATEGORY_ID);

const isMovingTransfer = (current: TransactionRow, changes: UpdateTransactionInput): boolean =>
  shouldStopTransfer(changes) || (hasText(changes.transferAccountId) && changes.transferAccountId !== current.transferAccountId);

const withoutTransferCategory = (current: TransactionRow, changes: UpdateTransactionInput): UpdateTransactionInput =>
  current.categoryId === TRANSFER_CATEGORY_ID && changes.categoryId === undefined ? { ...changes, categoryId: null } : changes;

function withoutTransferPayee(current: TransactionRow, changes: UpdateTransactionInput): UpdateTransactionInput {
  const { payee, ...rest } = changes;
  const categoryId = changes.categoryId === undefined ? current.categoryId : changes.categoryId;
  const isTransfer = Boolean(changes.transferAccountId) || categoryId === TRANSFER_CATEGORY_ID;
  if (!isTransfer || payee === undefined) {
    return changes;
  }
  if (payee !== TRANSFER_PAYEE && payee !== current.payee) {
    throw new BadRequestError(TRANSFER_PAYEE_FIXED);
  }
  return rest;
}

function pickChosenByHand(current: TransactionRow, changes: UpdateTransactionInput): Partial<TransactionRow> {
  const { categoryId, memo } = changes;
  const isRetyped = memo !== undefined && memo !== current.memo;
  return {
    ...(isRecategorised(changes) && { categoryByHand: categoryId !== null }),
    ...(isRetyped && { memoByHand: memo !== '' }),
  };
}

async function changeEach(ids: string[], change: (id: string) => Promise<void>): Promise<BulkResult> {
  const result: BulkResult = { changed: 0, skipped: [] };
  const wanted = new Set(ids);
  for (const transactionId of wanted) {
    try {
      await change(transactionId);
      result.changed++;
    } catch (error) {
      if (!(error instanceof BadRequestError || error instanceof NotFoundError)) {
        throw error;
      }
      result.skipped.push({ id: transactionId, reason: error.message });
    }
  }
  return result;
}

export class TransactionEditsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    return this.repository.runAtOnce(({ transactionEdits }) => transactionEdits.insertTransaction(input));
  }

  public async updateTransaction(transactionId: string, changes: UpdateTransactionInput): Promise<Transaction> {
    return this.repository.runAtOnce(({ transactionEdits }) => transactionEdits.changeTransaction(transactionId, changes));
  }

  public async editInBulk({ ids, addTags, removeTags, ...changes }: BulkEditInput): Promise<BulkResult> {
    await this.repository.categories.requireCategory(changes.categoryId, true);
    return changeEach(ids, async (transactionId) => {
      if (!addTags && !removeTags) {
        await this.updateTransaction(transactionId, changes);
        return;
      }
      const { tags } = await this.repository.transactions.getTransactionRow(transactionId);
      const kept = tags.filter((tag) => removeTags?.includes(tag) !== true);
      await this.updateTransaction(transactionId, { ...changes, tags: [...new Set([...kept, ...(addTags ?? [])])] });
    });
  }

  public async deleteInBulk(ids: string[]): Promise<BulkResult> {
    return changeEach(ids, (transactionId) => this.deleteTransaction(transactionId));
  }

  public async deleteTransaction(transactionId: string): Promise<void> {
    await this.repository.runAtOnce(({ transactionEdits }) => transactionEdits.removeTransaction(transactionId));
  }

  public async deletePotMovesFromEarlierVersions(accountId: string, payee: string): Promise<number> {
    const { transactions } = schema;
    const lacksLaterFields = and(
      isNull(transactions.bankPayee),
      isNull(transactions.potId),
      isNull(transactions.transferId),
      isNull(transactions.transferAccountId),
    );
    const deleted = await this.database
      .delete(transactions)
      .where(and(eq(transactions.accountId, accountId), eq(transactions.source, 'bank'), eq(transactions.payee, payee), lacksLaterFields))
      .returning({ id: transactions.id });
    return deleted.length;
  }

  private async insertTransaction(input: CreateTransactionInput): Promise<Transaction> {
    const { transferAccountId, ...fields } = input;
    await this.repository.accounts.getAccount(fields.accountId);
    await this.repository.categories.requireCategory(fields.categoryId, true);
    if (hasText(transferAccountId)) {
      await this.repository.accounts.requireTransferAccount(fields.accountId, transferAccountId);
    }
    const [created] = await this.database
      .insert(schema.transactions)
      .values({
        id: createId(),
        ...fields,
        categoryByHand: Boolean(fields.categoryId ?? transferAccountId),
        memoByHand: fields.memo !== '',
        source: 'manual',
      })
      .returning();
    const row = requirePresent(created);
    if (!hasText(transferAccountId)) {
      return toTransaction(row);
    }
    await this.repository.transfers.makeTransfer(row.id, transferAccountId);
    return this.repository.transactions.getTransaction(row.id);
  }

  private async changeTransaction(transactionId: string, asked: UpdateTransactionInput): Promise<Transaction> {
    await this.repository.categories.requireCategory(asked.categoryId, true);
    const current = await this.repository.transactions.getTransactionRow(transactionId);
    await this.requireCanChange(current, asked);
    const isStopsTransfer = await this.canStopTransfer(current, asked);
    const changes = isStopsTransfer ? withoutTransferCategory(current, asked) : asked;
    const { transferAccountId, ...fields } = withoutTransferPayee(current, changes);
    if (isRecategorised(changes)) {
      await this.repository.splits.clearSplits(transactionId);
    } else if (current.categoryId === SPLIT_CATEGORY_ID && fields.date !== undefined) {
      await this.moveSplitTransfers(current.id, fields.date);
    }
    if (isStopsTransfer) {
      await this.repository.transfers.breakTransfer(current);
    }
    await this.save(transactionId, { ...fields, ...pickChosenByHand(current, changes) });
    if (hasText(transferAccountId)) {
      await this.repository.transfers.makeTransfer(transactionId, transferAccountId);
    }
    const isSameTransfer = current.transferAccountId === transferAccountId;
    if (isSameTransfer || !(isStopsTransfer || hasText(transferAccountId))) {
      await this.updateOtherSide(current, fields);
    }
    return this.repository.transactions.getTransaction(transactionId);
  }

  private async canStopTransfer(current: TransactionRow, changes: UpdateTransactionInput): Promise<boolean> {
    return shouldStopTransfer(changes) && !(await this.repository.transfers.isSpentInPot(current));
  }

  private async removeTransaction(transactionId: string): Promise<void> {
    const row = await this.repository.transactions.getTransactionRow(transactionId);
    await this.requireNotKeptByBank(row, BANK_KEEPS_TRANSACTIONS);
    await this.repository.transfers.breakTransfer(row);
    if (row.categoryId === SPLIT_CATEGORY_ID) {
      await this.repository.splits.breakSplitTransfers(transactionId);
    }
    if (row.importId !== null && row.importId !== STARTING_BALANCE_ID) {
      await this.database.insert(schema.deletedImports).values({ accountId: row.accountId, importId: row.importId }).onConflictDoNothing();
    }
    await this.database.delete(schema.transactions).where(eq(schema.transactions.id, transactionId));
  }

  private async requireCanChange(current: TransactionRow, changes: UpdateTransactionInput): Promise<void> {
    const { categoryId, transferAccountId } = changes;
    if (categoryId === TRANSFER_CATEGORY_ID && !hasText(transferAccountId) && current.transferAccountId === null) {
      throw new BadRequestError(TRANSFER_NEEDS_ACCOUNT);
    }
    if (hasText(transferAccountId)) {
      requireOnBooks(current);
      await this.repository.accounts.requireTransferAccount(current.accountId, transferAccountId);
    }
    await this.requireCanChangeMoney(current, changes);
  }

  private async requireCanChangeMoney(current: TransactionRow, changes: UpdateTransactionInput): Promise<void> {
    const { amount = current.amount, date = current.date } = changes;
    if (amount !== current.amount || date !== current.date) {
      await this.requireNotKeptByBank(current, BANK_SETS_AMOUNT_AND_DATE);
    }
    if (amount !== current.amount) {
      await this.requireCanChangeAmount(current, changes);
    }
  }

  private async requireCanChangeAmount(current: TransactionRow, changes: UpdateTransactionInput): Promise<void> {
    if (current.categoryId === SPLIT_CATEGORY_ID && !isRecategorised(changes)) {
      throw new BadRequestError('Undo the split before changing the amount, so the parts still add up.');
    }
    if (!isMovingTransfer(current, changes) && (await this.isPartOfSplit(current))) {
      throw new BadRequestError('This is part of a split transaction. Change the amount there, so the parts still add up.');
    }
  }

  private async requireNotKeptByBank({ accountId, awaitingBank }: TransactionRow, refusal: string): Promise<void> {
    if (!awaitingBank && (await this.repository.bankLinks.isLinked(accountId))) {
      throw new BadRequestError(refusal);
    }
  }

  private async isPartOfSplit({ transferId }: TransactionRow): Promise<boolean> {
    if (transferId === null) {
      return false;
    }
    const other = await this.repository.transactions.getTransactionRow(transferId);
    return other.categoryId === SPLIT_CATEGORY_ID;
  }

  private async save(transactionId: string, fields: PossiblyUndefined<TransactionRow>): Promise<void> {
    if (Object.keys(fields).length === 0) {
      return;
    }
    await this.database.update(schema.transactions).set(pickDefined(fields)).where(eq(schema.transactions.id, transactionId));
  }

  private async moveSplitTransfers(transactionId: string, date: IsoDate): Promise<void> {
    await this.database
      .update(schema.transactions)
      .set({ date })
      .where(and(eq(schema.transactions.transferId, transactionId), eq(schema.transactions.madeForTransfer, true)));
  }

  private async updateOtherSide(
    current: TransactionRow,
    { amount, date }: { amount?: Minor | undefined; date?: IsoDate | undefined },
  ): Promise<void> {
    if (current.transferId === null || (amount === undefined && date === undefined)) {
      return;
    }
    await this.database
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
}
