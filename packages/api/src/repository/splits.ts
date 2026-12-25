import { sum } from '@budget/core';
import { requireOnBooks } from './shared.ts';
import { type Transaction, SPLIT_CATEGORY_ID, type Split, TRANSFER_CATEGORY_ID } from '@budget/core';
import * as schema from '../db/schema.ts';
import { inArray, asc, and, eq, isNotNull } from 'drizzle-orm';
import { BadRequestError } from '../errors.ts';
import { id, type TransactionRow, toTransaction } from './shared.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** The parts of split transactions. */
export class SplitsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  /** Fills in the parts of split transactions. */
  async withSplits(transactions: Transaction[]): Promise<Transaction[]> {
    const split = transactions.filter((transaction) => transaction.categoryId === SPLIT_CATEGORY_ID).map((t) => t.id);
    if (split.length === 0) return transactions;
    const rows = await this.db
      .select()
      .from(schema.transactionSplits)
      .where(inArray(schema.transactionSplits.transactionId, split))
      .orderBy(asc(schema.transactionSplits.sortOrder));
    return transactions.map((transaction) => ({
      ...transaction,
      splits: rows
        .filter((row) => row.transactionId === transaction.id)
        .map(({ categoryId, amount, payee, transferAccountId }) => ({ categoryId, amount, payee, transferAccountId })),
    }));
  }

  /** Takes away the other sides of a split's transfer parts, except `keep`. */
  async breakSplitTransfers(transactionId: string, keep?: string): Promise<void> {
    const parts = await this.db
      .select({ transferId: schema.transactionSplits.transferId })
      .from(schema.transactionSplits)
      .where(and(eq(schema.transactionSplits.transactionId, transactionId), isNotNull(schema.transactionSplits.transferId)));
    for (const { transferId } of parts) {
      if (transferId !== keep) await this.repository.transfers.dropSide(transferId as string);
    }
  }

  /** Undoes a split, leaving the transaction uncategorised. `keep` is a transfer side that stays. */
  async undoSplit(transactionId: string, keep?: string): Promise<void> {
    await this.breakSplitTransfers(transactionId, keep);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    await this.db
      .update(schema.transactions)
      .set({ categoryId: null, categoryByHand: false })
      .where(eq(schema.transactions.id, transactionId));
  }

  /**
   * Splits a transaction across categories. The parts must add up to its
   * amount. A part can be a transfer to another account, which then gets the
   * money's other side. An empty list undoes a split, leaving it uncategorised.
   */
  async splitTransaction(transactionId: string, splits: readonly Split[]): Promise<Transaction> {
    const existing = await this.repository.transactions.transactionRow(transactionId);
    await this.requireCanSplit(existing, splits);
    await this.repository.transfers.breakTransfer(existing);
    await this.clearSplits(transactionId);
    for (const [index, split] of splits.entries()) await this.addPart(existing, split, index);
    const isSplit = splits.length > 0;
    const [row] = (await this.db
      .update(schema.transactions)
      .set({ categoryId: isSplit ? SPLIT_CATEGORY_ID : null, categoryByHand: isSplit })
      .where(eq(schema.transactions.id, transactionId))
      .returning()) as [TransactionRow];
    return (await this.withSplits([toTransaction(row)]))[0] as Transaction;
  }

  /** Checks a transaction can be split like this, before anything changes. */
  private async requireCanSplit(transaction: TransactionRow, splits: readonly Split[]): Promise<void> {
    if (await this.repository.transfers.spentInPot(transaction)) throw new BadRequestError('Money moved to or from a pot can’t be split');
    if (splits.length > 0 && sum(splits.map((split) => split.amount)) !== transaction.amount) {
      throw new BadRequestError('The parts of a split must add up to the transaction’s amount');
    }
    for (const split of splits) {
      await this.repository.categories.requireCategory(split.categoryId, true);
      if (split.categoryId !== TRANSFER_CATEGORY_ID) continue;
      requireOnBooks(transaction);
      await this.repository.accounts.requireTransferAccount(transaction.accountId, split.transferAccountId as string);
    }
  }

  /** Takes a split's parts away, with the other sides of any that are transfers. */
  async clearSplits(transactionId: string): Promise<void> {
    await this.breakSplitTransfers(transactionId);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
  }

  private async addPart(transaction: TransactionRow, split: Split, sortOrder: number): Promise<void> {
    const transferAccountId = split.categoryId === TRANSFER_CATEGORY_ID ? split.transferAccountId : null;
    const payee = split.payee || transaction.payee;
    const transferId = transferAccountId
      ? await this.repository.transfers.otherSide(transaction, split.amount, payee, transferAccountId)
      : null;
    await this.db
      .insert(schema.transactionSplits)
      .values({ id: id(), transactionId: transaction.id, ...split, transferAccountId, transferId, sortOrder });
  }
}
