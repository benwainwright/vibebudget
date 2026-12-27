import * as schema from '#src/db/schema.ts';
import { eq, and, isNull, sql, between } from 'drizzle-orm';
import { TRANSFER_CATEGORY_ID, addDays, SPLIT_CATEGORY_ID, required } from '@budget/core';
import { type TransactionRow, ON_BOOKS, TRANSFER_MATCH_DAYS, daysApart, id } from './shared.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

interface OtherSideInput {
  row: TransactionRow;
  amount: number;
  payee: string;
  toAccountId: string;
}

interface ImportedSideInput {
  row: TransactionRow;
  amount: number;
  toAccountId: string;
}

export class TransfersStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async transferCategory(accountId: string): Promise<string> {
    const [account] = await this.database
      .select({ spentOn: schema.accounts.spentOn })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId));
    return account?.spentOn ?? TRANSFER_CATEGORY_ID;
  }

  public async otherSide({ row, amount, payee, toAccountId }: OtherSideInput): Promise<string> {
    const match = await this.importedSide({ row, amount, toAccountId });
    const side = {
      categoryId: await this.transferCategory(row.accountId),
      transferAccountId: row.accountId,
      transferId: row.id,
    };
    if (match) {
      await this.database
        .update(schema.transactions)
        .set(side)
        .where(eq(schema.transactions.id, match.id));
      return match.id;
    }
    const otherId = id();
    await this.database.insert(schema.transactions).values({
      ...side,
      id: otherId,
      accountId: toAccountId,
      date: row.date,
      amount: -amount,
      payee,
      memo: row.memo,
      source: 'manual',
      madeForTransfer: true,
    });
    return otherId;
  }

  public async dropSide(sideId: string): Promise<void> {
    const [found] = await this.database
      .select()
      .from(schema.transactions)
      .where(eq(schema.transactions.id, sideId));
    const side = required(found);
    if (side.madeForTransfer) {
      await this.database.delete(schema.transactions).where(eq(schema.transactions.id, side.id));
    } else {
      await this.database
        .update(schema.transactions)
        .set({ categoryId: null, categoryByHand: false, transferAccountId: null, transferId: null })
        .where(eq(schema.transactions.id, side.id));
    }
  }

  public async breakTransfer(row: TransactionRow): Promise<void> {
    if (row.transferId === null) {
      return;
    }
    const [found] = await this.database
      .select()
      .from(schema.transactions)
      .where(eq(schema.transactions.id, row.transferId));
    const other = required(found);
    await this.database
      .update(schema.transactions)
      .set({ transferAccountId: null, transferId: null })
      .where(eq(schema.transactions.id, row.id));
    if (other.categoryId === SPLIT_CATEGORY_ID) {
      await this.repository.splits.undoSplit(other.id, row.id);
    } else {
      await this.dropSide(other.id);
    }
  }

  public async makeTransfer(transactionId: string, toAccountId: string): Promise<void> {
    const row = await this.repository.transactions.transactionRow(transactionId);
    const categoryId = await this.transferCategory(toAccountId);
    if (row.transferId !== null && row.transferAccountId === toAccountId) {
      await this.database
        .update(schema.transactions)
        .set({ categoryId })
        .where(eq(schema.transactions.id, transactionId));
      return;
    }
    await this.repository.accounts.requireTransferAccount(row.accountId, toAccountId);
    await this.breakTransfer(row);
    if (row.categoryId === SPLIT_CATEGORY_ID) {
      await this.repository.splits.breakSplitTransfers(transactionId);
    }
    await this.database
      .delete(schema.transactionSplits)
      .where(eq(schema.transactionSplits.transactionId, transactionId));
    const otherId = await this.otherSide({
      row,
      amount: row.amount,
      payee: row.payee,
      toAccountId,
    });
    await this.database
      .update(schema.transactions)
      .set({ categoryId, transferAccountId: toAccountId, transferId: otherId })
      .where(eq(schema.transactions.id, transactionId));
  }

  public async spentInPot({ transferAccountId }: TransactionRow): Promise<boolean> {
    return (
      transferAccountId !== null &&
      (await this.transferCategory(transferAccountId)) !== TRANSFER_CATEGORY_ID
    );
  }

  private async importedSide({
    row,
    amount,
    toAccountId,
  }: ImportedSideInput): Promise<TransactionRow | undefined> {
    const { transactions, accounts } = schema;
    const earliest = addDays(row.date, -TRANSFER_MATCH_DAYS);
    const latest = addDays(row.date, TRANSFER_MATCH_DAYS);
    const candidates = await this.database
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.accountId, toAccountId),
          ON_BOOKS,
          eq(transactions.amount, -amount),
          isNull(transactions.transferId),
          sql`(${transactions.potId} is null or ${transactions.potId} is distinct from (select ${accounts.externalId} from ${accounts} where ${accounts.id} = ${toAccountId}))`,
          sql`(${transactions.categoryId} is null or ${transactions.categoryId} = ${TRANSFER_CATEGORY_ID})`,
          between(transactions.date, earliest, latest),
        ),
      );
    return candidates.toSorted(
      (first, second) => daysApart(first.date, row.date) - daysApart(second.date, row.date),
    )[0];
  }
}
