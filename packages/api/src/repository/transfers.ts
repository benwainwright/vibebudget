import * as schema from '../db/schema.ts';
import { eq, and, isNull, sql, gte } from 'drizzle-orm';
import { TRANSFER_CATEGORY_ID, addDays, SPLIT_CATEGORY_ID } from '@budget/core';
import { type TransactionRow, ON_BOOKS, TRANSFER_MATCH_DAYS, daysApart, id } from './shared.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** The two sides of transfers. */
export class TransfersStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  /** What a transfer to or from an account is filed under: the category a pot's money counts as spent on, if it has one. */
  async transferCategory(accountId: string): Promise<string> {
    const [account] = await this.db
      .select({ spentOn: schema.accounts.spentOn })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId));
    return account?.spentOn ?? TRANSFER_CATEGORY_ID;
  }

  /**
   * The other side of money moving from `row`'s account to another: a
   * transaction already imported there for the opposite amount within a few
   * days if there is one, otherwise a new one. Either way it points back at `row`.
   */
  async otherSide(row: TransactionRow, amount: number, payee: string, toAccountId: string): Promise<string> {
    const match = await this.importedSide(row, amount, toAccountId);
    const side = { categoryId: await this.transferCategory(row.accountId), transferAccountId: row.accountId, transferId: row.id };
    if (match) {
      await this.db.update(schema.transactions).set(side).where(eq(schema.transactions.id, match.id));
      return match.id;
    }
    const otherId = id();
    await this.db.insert(schema.transactions).values({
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

  /** The closest transaction already in an account that could be the other side of money moving there from `row`'s. */
  private async importedSide(row: TransactionRow, amount: number, toAccountId: string): Promise<TransactionRow | undefined> {
    const { transactions, accounts } = schema;
    const candidates = await this.db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.accountId, toAccountId),
          ON_BOOKS,
          eq(transactions.amount, -amount),
          isNull(transactions.transferId),
          // A payment made from the pot itself is spending, whatever moves in or out of it for the same amount.
          sql`(${transactions.potId} is null or ${transactions.potId} is distinct from (select ${accounts.externalId} from ${accounts} where ${accounts.id} = ${toAccountId}))`,
          sql`(${transactions.categoryId} is null or ${transactions.categoryId} = ${TRANSFER_CATEGORY_ID})`,
          gte(transactions.date, addDays(row.date, -TRANSFER_MATCH_DAYS)),
          sql`${transactions.date} <= ${addDays(row.date, TRANSFER_MATCH_DAYS)}`,
        ),
      );
    return candidates.sort((a, b) => daysApart(a.date, row.date) - daysApart(b.date, row.date))[0];
  }

  /** Takes away the other side of a transfer: deleted if this app made it up, otherwise left needing a category. */
  async dropSide(sideId: string): Promise<void> {
    const [side] = (await this.db.select().from(schema.transactions).where(eq(schema.transactions.id, sideId))) as [TransactionRow];
    if (side.madeForTransfer) {
      await this.db.delete(schema.transactions).where(eq(schema.transactions.id, side.id));
    } else {
      await this.db
        .update(schema.transactions)
        .set({ categoryId: null, categoryByHand: false, transferAccountId: null, transferId: null })
        .where(eq(schema.transactions.id, side.id));
    }
  }

  /**
   * Stops a transaction being a transfer. A side this app made up is deleted;
   * one from the bank stays, needing a category again. When the other side is
   * a split transaction with a part moving money here, that split is undone.
   */
  async breakTransfer(row: TransactionRow): Promise<void> {
    if (row.transferId === null) return;
    // Deleting either side clears the other's link, so the other side is always there.
    const [other] = (await this.db.select().from(schema.transactions).where(eq(schema.transactions.id, row.transferId))) as [
      TransactionRow,
    ];
    await this.db.update(schema.transactions).set({ transferAccountId: null, transferId: null }).where(eq(schema.transactions.id, row.id));
    if (other.categoryId === SPLIT_CATEGORY_ID) await this.repository.splits.undoSplit(other.id, row.id);
    else await this.dropSide(other.id);
  }

  /**
   * Makes a transaction a transfer to or from another account. The money's
   * other side is a transaction there: one already imported from the bank if
   * there is one for the opposite amount within a few days, otherwise a new one.
   */
  async makeTransfer(transactionId: string, toAccountId: string): Promise<void> {
    const row = await this.repository.transactions.transactionRow(transactionId);
    const categoryId = await this.transferCategory(toAccountId);
    if (row.transferId !== null && row.transferAccountId === toAccountId) {
      await this.db.update(schema.transactions).set({ categoryId }).where(eq(schema.transactions.id, transactionId));
      return;
    }
    await this.repository.accounts.requireTransferAccount(row.accountId, toAccountId);
    await this.breakTransfer(row);
    if (row.categoryId === SPLIT_CATEGORY_ID) await this.repository.splits.breakSplitTransfers(transactionId);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    const otherId = await this.otherSide(row, row.amount, row.payee, toAccountId);
    await this.db
      .update(schema.transactions)
      .set({ categoryId, transferAccountId: toAccountId, transferId: otherId })
      .where(eq(schema.transactions.id, transactionId));
  }

  /** Whether a transaction moves money in or out of a pot whose money counts as spent, so it has a category as well as another side. */
  async spentInPot({ transferAccountId }: TransactionRow): Promise<boolean> {
    return transferAccountId !== null && (await this.transferCategory(transferAccountId)) !== TRANSFER_CATEGORY_ID;
  }
}
