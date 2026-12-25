import type { AccountRow } from './shared.ts';
import { type PotAccountRow, toIso, id, ON_BOOKS, type PotTransferRecord } from './shared.ts';
import * as schema from '../db/schema.ts';
import { eq, and, isNotNull, asc, inArray, like, desc } from 'drizzle-orm';
import { BadRequestError, NotFoundError } from '../errors.ts';
import { TRANSFER_CATEGORY_ID } from '@budget/core';
import type { Database } from '../db/client.ts';

/** Savings pots: the accounts that hold them, what their money counts as, and moves in and out of them. */
export class PotsStore {
  constructor(private readonly db: Database) {}

  /** The accounts that hold an account's savings pots, by the bank's pot id. */
  async potAccounts(accountId: string): Promise<Map<string, PotAccountRow>> {
    const rows = await this.db
      .select({
        id: schema.accounts.id,
        potId: schema.accounts.externalId,
        name: schema.accounts.name,
        closed: schema.accounts.closed,
        createdAt: schema.accounts.createdAt,
      })
      .from(schema.accounts)
      .where(eq(schema.accounts.potOf, accountId));
    return new Map(rows.map((row) => [row.potId as string, { ...row, createdAt: toIso(row.createdAt) } as PotAccountRow]));
  }

  /**
   * Makes or updates the account that holds one of an account's savings pots.
   * A pot the bank has deleted keeps its account, closed.
   */
  async savePotAccount(parent: { id: string; bankLinkId: string; currency: string }, pot: { id: string; name: string; deleted: boolean }) {
    const values = { name: pot.name, closed: pot.deleted, bankLinkId: parent.bankLinkId };
    const [existing] = await this.db.select({ id: schema.accounts.id }).from(schema.accounts).where(eq(schema.accounts.externalId, pot.id));
    if (existing) {
      await this.db.update(schema.accounts).set(values).where(eq(schema.accounts.id, existing.id));
      return existing.id;
    }
    const accountId = id();
    await this.db
      .insert(schema.accounts)
      .values({ id: accountId, type: 'savings', currency: parent.currency, externalId: pot.id, potOf: parent.id, ...values });
    return accountId;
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
    const [pot] = await this.db.select().from(schema.accounts).where(eq(schema.accounts.id, accountId));
    if (!pot) throw new NotFoundError('Account', accountId);
    if (pot.potOf === null) throw new BadRequestError('Only money put in a pot can count as spent');
    if (pot.spentOn === categoryId) return;
    if (categoryId === null) await this.countAsTransfers(accountId);
    else await this.countAsSpent(pot, categoryId);
  }

  private async countAsTransfers(accountId: string): Promise<void> {
    await this.db.update(schema.accounts).set({ spentOn: null, onBudget: true }).where(eq(schema.accounts.id, accountId));
    await this.db
      .update(schema.transactions)
      .set({ categoryId: TRANSFER_CATEGORY_ID, categoryByHand: false })
      .where(eq(schema.transactions.transferAccountId, accountId));
  }

  private async countAsSpent(pot: AccountRow, categoryId: string): Promise<void> {
    const { accounts, transactions } = schema;
    await this.requireHoldsNothing(pot);
    await this.db.update(accounts).set({ spentOn: categoryId, onBudget: false }).where(eq(accounts.id, pot.id));
    const moved =
      pot.spentOn === null
        ? // Only transfers: a split with a part that moves money here has its own categories.
          and(eq(transactions.categoryId, TRANSFER_CATEGORY_ID), inArray(transactions.transferId, await this.movesSinceEmpty(pot.id)))
        : // Ones you gave another category yourself keep it.
          eq(transactions.categoryId, pot.spentOn);
    await this.db
      .update(transactions)
      .set({ categoryId })
      .where(and(eq(transactions.transferAccountId, pot.id), moved));
  }

  /** Checks a pot doesn't hold the budget's money, which counting it as spent would lose. */
  private async requireHoldsNothing(pot: AccountRow): Promise<void> {
    const { categories, categoryGroups } = schema;
    const potId = pot.externalId as string;
    const holding = [
      ...(await this.db.select({ name: categoryGroups.name }).from(categoryGroups).where(eq(categoryGroups.potId, potId))),
      ...(await this.db.select({ name: categories.name }).from(categories).where(eq(categories.potId, potId))),
    ];
    if (holding.length === 0) return;
    const names = holding.map(({ name }) => name).join(', ');
    throw new BadRequestError(`${pot.name} holds the money budgeted for ${names}. Choose another pot for that first.`);
  }

  /** The moves in and out of a pot since it was last empty, which what's in it now is made of. */
  private async movesSinceEmpty(accountId: string): Promise<string[]> {
    const { transactions } = schema;
    const ledger = await this.db
      .select({ id: transactions.id, amount: transactions.amount })
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), ON_BOOKS))
      .orderBy(asc(transactions.date), asc(transactions.createdAt), asc(transactions.id));
    let balance = 0;
    const balances = ledger.map((row) => (balance += row.amount));
    return ledger.slice(balances.lastIndexOf(0) + 1).map((row) => row.id);
  }

  async recordPotTransfer(transfer: Omit<PotTransferRecord, 'id' | 'createdAt'>): Promise<PotTransferRecord> {
    const [row] = await this.db
      .insert(schema.potTransfers)
      .values({ id: id(), ...transfer })
      .returning();
    return row as PotTransferRecord;
  }

  /** The dedupe ids of a pot's moves the bank has made that start like this one, newest first. */
  async donePotMoves(potId: string, start: string): Promise<string[]> {
    const { potTransfers } = schema;
    const rows = await this.db
      .select({ dedupeId: potTransfers.dedupeId })
      .from(potTransfers)
      .where(and(eq(potTransfers.potId, potId), eq(potTransfers.status, 'done'), like(potTransfers.dedupeId, `${start}%`)))
      .orderBy(desc(potTransfers.createdAt), desc(potTransfers.id));
    return rows.map((row) => row.dedupeId);
  }

  /** The most recent transfers, newest first. */
  async recentPotTransfers(limit: number): Promise<PotTransferRecord[]> {
    return await this.db
      .select()
      .from(schema.potTransfers)
      .orderBy(desc(schema.potTransfers.createdAt), desc(schema.potTransfers.id))
      .limit(limit);
  }
}
