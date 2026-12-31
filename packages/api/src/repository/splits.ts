import { requirePresent, sum, hasText, type Transaction, SPLIT_CATEGORY_ID, type Split, TRANSFER_CATEGORY_ID } from '@budget/core';
import { requireOnBooks, createId, type TransactionRow, toTransaction } from './shared.ts';
import * as schema from '#src/db/schema.ts';
import { inArray, asc, and, eq, isNotNull } from 'drizzle-orm';
import { BadRequestError } from '#src/errors.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

interface AddPartInput {
  transaction: TransactionRow;
  split: Split;
  sortOrder: number;
}

export class SplitsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async withSplits(transactions: Transaction[]): Promise<Transaction[]> {
    const split = transactions.filter((transaction) => transaction.categoryId === SPLIT_CATEGORY_ID).map((transaction) => transaction.id);
    if (split.length === 0) {
      return transactions;
    }
    const rows = await this.database
      .select()
      .from(schema.transactionSplits)
      .where(inArray(schema.transactionSplits.transactionId, split))
      .orderBy(asc(schema.transactionSplits.sortOrder));
    return transactions.map((transaction) => ({
      ...transaction,
      splits: rows
        .filter((row) => row.transactionId === transaction.id)
        .map(({ categoryId, amount, payee, transferAccountId }) => ({
          categoryId: transferAccountId === null ? categoryId : TRANSFER_CATEGORY_ID,
          amount,
          payee,
          transferAccountId,
        })),
    }));
  }

  public async breakSplitTransfers(transactionId: string, keep?: string): Promise<void> {
    const parts = await this.database
      .select({ transferId: schema.transactionSplits.transferId })
      .from(schema.transactionSplits)
      .where(and(eq(schema.transactionSplits.transactionId, transactionId), isNotNull(schema.transactionSplits.transferId)));
    for (const { transferId } of parts) {
      if (transferId !== null && transferId !== keep) {
        await this.repository.transfers.dropSide(transferId);
      }
    }
  }

  public async undoSplit(transactionId: string, keep?: string): Promise<void> {
    await this.breakSplitTransfers(transactionId, keep);
    await this.database.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    await this.database
      .update(schema.transactions)
      .set({ categoryId: null, categoryByHand: false })
      .where(eq(schema.transactions.id, transactionId));
  }

  public async splitTransaction(transactionId: string, parts: readonly Split[]): Promise<Transaction> {
    return this.repository.runAtOnce(({ splits }) => splits.replaceParts(transactionId, parts));
  }

  public async clearSplits(transactionId: string): Promise<void> {
    await this.breakSplitTransfers(transactionId);
    await this.database.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
  }

  private async replaceParts(transactionId: string, splits: readonly Split[]): Promise<Transaction> {
    const existing = await this.repository.transactions.getTransactionRow(transactionId);
    await this.requireCanSplit(existing, splits);
    await this.repository.transfers.breakTransfer(existing);
    await this.clearSplits(transactionId);
    for (const [index, split] of splits.entries()) {
      await this.addPart({ transaction: existing, split, sortOrder: index });
    }
    const isSplit = splits.length > 0;
    const [row] = await this.database
      .update(schema.transactions)
      .set({ categoryId: isSplit ? SPLIT_CATEGORY_ID : null, categoryByHand: isSplit })
      .where(eq(schema.transactions.id, transactionId))
      .returning();
    const [first] = await this.withSplits([toTransaction(requirePresent(row))]);
    return requirePresent(first);
  }

  private async requireCanSplit(transaction: TransactionRow, splits: readonly Split[]): Promise<void> {
    if (await this.repository.transfers.isSpentInPot(transaction)) {
      throw new BadRequestError('Money moved to or from a pot can’t be split');
    }
    if (splits.length > 0 && sum(splits.map((split) => split.amount)) !== transaction.amount) {
      throw new BadRequestError('The parts of a split must add up to the transaction’s amount');
    }
    for (const split of splits) {
      await this.repository.categories.requireCategory(split.categoryId, true);
      if (split.categoryId !== TRANSFER_CATEGORY_ID) {
        continue;
      }
      requireOnBooks(transaction);
      await this.repository.accounts.requireTransferAccount(transaction.accountId, requirePresent(split.transferAccountId));
    }
  }

  private async addPart({ transaction, split, sortOrder }: AddPartInput): Promise<void> {
    const transferAccountId = split.categoryId === TRANSFER_CATEGORY_ID ? split.transferAccountId : null;
    const payee = split.payee || transaction.payee;
    const { transfers } = this.repository;
    const sides = hasText(transferAccountId)
      ? {
          categoryId: await transfers.findTransferCategory(transferAccountId),
          transferId: await transfers.addOtherSide({ row: transaction, amount: split.amount, payee, toAccountId: transferAccountId }),
        }
      : { transferId: null };
    await this.database
      .insert(schema.transactionSplits)
      .values({ id: createId(), transactionId: transaction.id, ...split, transferAccountId, ...sides, sortOrder });
  }
}
