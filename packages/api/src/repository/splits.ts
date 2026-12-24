import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, addDays, type Transaction } from '@budget/core';
import { and, asc, eq, gte, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { BadRequestError, NotFoundError } from '../errors.ts';
import { type TransactionRow, TRANSFER_MATCH_DAYS, daysApart, id, ON_BOOKS } from './shared.ts';
import { StoreBase } from './base.ts';

/** The two sides of transfers, and the parts of split transactions. */
export class SplitStore extends StoreBase {
  protected async transactionRow(transactionId: string): Promise<TransactionRow> {
    const [row] = await this.db.select().from(schema.transactions).where(eq(schema.transactions.id, transactionId));
    if (!row) throw new NotFoundError('Transaction', transactionId);
    return row;
  }

  /** Fills in the parts of split transactions. */
  protected async withSplits(transactions: Transaction[]): Promise<Transaction[]> {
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

  /** What a transfer to or from an account is filed under: the category a pot's money counts as spent on, if it has one. */
  protected async transferCategory(accountId: string): Promise<string> {
    const [account] = await this.db
      .select({ spentOn: schema.accounts.spentOn })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId));
    return account?.spentOn ?? TRANSFER_CATEGORY_ID;
  }

  /** Checks the budget's money can be kept in a pot. */
  async requirePotToHold(potId: string | null | undefined): Promise<void> {
    if (potId == null) return;
    const [spent] = await this.db
      .select({ name: schema.accounts.name })
      .from(schema.accounts)
      .where(and(eq(schema.accounts.externalId, potId), isNotNull(schema.accounts.spentOn)));
    if (spent) throw new BadRequestError(`Money put in ${spent.name} counts as spent, so it can’t hold the budget’s money`);
  }

  /**
   * Makes money put in a pot count as spent on a category, and money that
   * comes back out as returned to it, taking the pot off the budget; or, with
   * no category, makes it transfers again. What's in the pot already counts
   * as spent, when it went in: that's every move since the pot was last empty.
   * Moves before then cancel out, so they stay as they are.
   */
  async setPotSpending(accountId: string, categoryId: string | null): Promise<void> {
    const { accounts, categories, categoryGroups, transactions } = schema;
    const [pot] = await this.db.select().from(accounts).where(eq(accounts.id, accountId));
    if (!pot) throw new NotFoundError('Account', accountId);
    if (pot.potOf === null) throw new BadRequestError('Only money put in a pot can count as spent');
    if (pot.spentOn === categoryId) return;
    const moves = eq(transactions.transferAccountId, accountId);
    if (categoryId === null) {
      await this.db.update(accounts).set({ spentOn: null, onBudget: true }).where(eq(accounts.id, accountId));
      await this.db.update(transactions).set({ categoryId: TRANSFER_CATEGORY_ID, categoryByHand: false }).where(moves);
      return;
    }
    const potId = pot.externalId as string;
    const holding = [
      ...(await this.db.select({ name: categoryGroups.name }).from(categoryGroups).where(eq(categoryGroups.potId, potId))),
      ...(await this.db.select({ name: categories.name }).from(categories).where(eq(categories.potId, potId))),
    ];
    if (holding.length > 0) {
      throw new BadRequestError(
        `${pot.name} holds the money budgeted for ${holding.map(({ name }) => name).join(', ')}. Choose another pot for that first.`,
      );
    }
    await this.db.update(accounts).set({ spentOn: categoryId, onBudget: false }).where(eq(accounts.id, accountId));
    if (pot.spentOn !== null) {
      // Ones you gave another category yourself keep it.
      await this.db
        .update(transactions)
        .set({ categoryId })
        .where(and(moves, eq(transactions.categoryId, pot.spentOn)));
      return;
    }
    const ledger = await this.db
      .select({ id: transactions.id, amount: transactions.amount })
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), ON_BOOKS))
      .orderBy(asc(transactions.date), asc(transactions.createdAt), asc(transactions.id));
    let balance = 0;
    let sinceEmpty: string[] = [];
    for (const row of ledger) {
      balance += row.amount;
      if (balance === 0) sinceEmpty = [];
      else sinceEmpty.push(row.id);
    }
    // Only transfers: a split with a part that moves money here has its own categories.
    await this.db
      .update(transactions)
      .set({ categoryId })
      .where(and(moves, eq(transactions.categoryId, TRANSFER_CATEGORY_ID), inArray(transactions.transferId, sinceEmpty)));
  }

  /**
   * The other side of money moving from `row`'s account to another: a
   * transaction already imported there for the opposite amount within a few
   * days if there is one, otherwise a new one. Either way it points back at `row`.
   */
  protected async otherSide(row: TransactionRow, amount: number, payee: string, toAccountId: string): Promise<string> {
    const candidates = await this.db
      .select()
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.accountId, toAccountId),
          ON_BOOKS,
          eq(schema.transactions.amount, -amount),
          isNull(schema.transactions.transferId),
          // A payment made from the pot itself is spending, whatever moves in or out of it for the same amount.
          sql`(${schema.transactions.potId} is null or ${schema.transactions.potId} is distinct from (select ${schema.accounts.externalId} from ${schema.accounts} where ${schema.accounts.id} = ${toAccountId}))`,
          sql`(${schema.transactions.categoryId} is null or ${schema.transactions.categoryId} = ${TRANSFER_CATEGORY_ID})`,
          gte(schema.transactions.date, addDays(row.date, -TRANSFER_MATCH_DAYS)),
          sql`${schema.transactions.date} <= ${addDays(row.date, TRANSFER_MATCH_DAYS)}`,
        ),
      );
    const categoryId = await this.transferCategory(row.accountId);
    const [match] = candidates.sort((a, b) => daysApart(a.date, row.date) - daysApart(b.date, row.date));
    if (match) {
      await this.db
        .update(schema.transactions)
        .set({ categoryId, transferAccountId: row.accountId, transferId: row.id })
        .where(eq(schema.transactions.id, match.id));
      return match.id;
    }
    const otherId = id();
    await this.db.insert(schema.transactions).values({
      id: otherId,
      accountId: toAccountId,
      date: row.date,
      amount: -amount,
      payee,
      memo: row.memo,
      categoryId,
      source: 'manual',
      transferAccountId: row.accountId,
      transferId: row.id,
      madeForTransfer: true,
    });
    return otherId;
  }

  /** Takes away the other side of a transfer: deleted if this app made it up, otherwise left needing a category. */
  protected async dropSide(sideId: string): Promise<void> {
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
  protected async breakTransfer(row: TransactionRow): Promise<void> {
    if (row.transferId === null) return;
    // Deleting either side clears the other's link, so the other side is always there.
    const [other] = (await this.db.select().from(schema.transactions).where(eq(schema.transactions.id, row.transferId))) as [
      TransactionRow,
    ];
    await this.db.update(schema.transactions).set({ transferAccountId: null, transferId: null }).where(eq(schema.transactions.id, row.id));
    if (other.categoryId === SPLIT_CATEGORY_ID) await this.undoSplit(other.id, row.id);
    else await this.dropSide(other.id);
  }

  /** Takes away the other sides of a split's transfer parts, except `keep`. */
  protected async breakSplitTransfers(transactionId: string, keep?: string): Promise<void> {
    const parts = await this.db
      .select({ transferId: schema.transactionSplits.transferId })
      .from(schema.transactionSplits)
      .where(and(eq(schema.transactionSplits.transactionId, transactionId), isNotNull(schema.transactionSplits.transferId)));
    for (const { transferId } of parts) {
      if (transferId !== keep) await this.dropSide(transferId as string);
    }
  }

  /** Undoes a split, leaving the transaction uncategorised. `keep` is a transfer side that stays. */
  protected async undoSplit(transactionId: string, keep?: string): Promise<void> {
    await this.breakSplitTransfers(transactionId, keep);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    await this.db
      .update(schema.transactions)
      .set({ categoryId: null, categoryByHand: false })
      .where(eq(schema.transactions.id, transactionId));
  }
}
