import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Account, type CreateAccountInput, type UpdateAccountInput } from '@budget/core';
import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { BadRequestError, NotFoundError } from '../errors.ts';
import {
  type BankLink,
  type NewBankLink,
  type AccountRow,
  type LinkedAccount,
  type PotAccountRow,
  type NewLinkedAccount,
  id,
  toIso,
  ON_BOOKS,
} from './shared.ts';
import { CategoryStore } from './categories.ts';

/** Accounts, their savings pots, and the bank links they sync through. */
export class AccountStore extends CategoryStore {
  async listAccounts(): Promise<Account[]> {
    const rows = await this.db
      .select({
        account: schema.accounts,
        link: schema.bankLinks,
        balance: sql<string>`coalesce((select sum(${schema.transactions.amount}) from ${schema.transactions} where ${schema.transactions.accountId} = ${schema.accounts.id} and not ${schema.transactions.awaitingBank}), 0)`,
      })
      .from(schema.accounts)
      .leftJoin(schema.bankLinks, eq(schema.accounts.bankLinkId, schema.bankLinks.id))
      .orderBy(asc(schema.accounts.createdAt), asc(schema.accounts.name));
    return rows.map(({ account, link, balance }) => this.toAccount(account, link, Number(balance)));
  }

  /** Money in and out of the open accounts on the budget each day from a date, for what was on hand before today. */
  async budgetChangesSince(from: string): Promise<{ date: string; amount: number }[]> {
    const rows = await this.db
      .select({ date: schema.transactions.date, amount: sql<string>`sum(${schema.transactions.amount})` })
      .from(schema.transactions)
      .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
      .where(and(ON_BOOKS, eq(schema.accounts.onBudget, true), eq(schema.accounts.closed, false), gte(schema.transactions.date, from)))
      .groupBy(schema.transactions.date)
      .orderBy(asc(schema.transactions.date));
    return rows.map((row) => ({ date: row.date, amount: Number(row.amount) }));
  }

  async getAccount(accountId: string): Promise<Account> {
    const account = (await this.listAccounts()).find((candidate) => candidate.id === accountId);
    if (!account) throw new NotFoundError('Account', accountId);
    return account;
  }

  protected toAccount(row: AccountRow, link: BankLink | null, balance: number): Account {
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      onBudget: row.onBudget,
      closed: row.closed,
      hidden: row.hidden,
      currency: row.currency,
      balance,
      bankBalance: row.bankBalance,
      lastSyncedAt: toIso(row.lastSyncedAt),
      pot: row.potOf ? { accountId: row.potOf, potId: row.externalId as string, spentOn: row.spentOn } : null,
      bank: link
        ? {
            provider: link.provider,
            institutionId: link.institutionId,
            institutionName: link.institutionName,
            status: link.status === 'expired' ? 'expired' : 'linked',
            lastSyncedAt: toIso(row.lastSyncedAt),
            accessExpiresAt: toIso(link.accessExpiresAt),
          }
        : null,
    };
  }

  /** Checks the other account of a transfer exists and isn't the one the money is already in. */
  protected async requireTransferAccount(fromAccountId: string, toAccountId: string): Promise<void> {
    if (toAccountId === fromAccountId) throw new BadRequestError('A transfer needs two different accounts');
    await this.getAccount(toAccountId);
  }

  /**
   * Creates an account. A non-zero starting balance is recorded as a
   * transaction categorised as income, so it becomes Ready to Assign.
   */
  async createAccount(input: CreateAccountInput, today: string): Promise<Account> {
    const accountId = id();
    await this.db.insert(schema.accounts).values({
      id: accountId,
      name: input.name,
      type: input.type,
      onBudget: input.onBudget,
      currency: input.currency,
    });
    if (input.startingBalance !== 0) {
      await this.db.insert(schema.transactions).values({
        id: id(),
        accountId,
        date: input.startingDate ?? today,
        amount: input.startingBalance,
        payee: 'Starting balance',
        categoryId: INCOME_CATEGORY_ID,
        source: 'manual',
      });
    }
    return this.getAccount(accountId);
  }

  async createLinkedAccount(input: NewLinkedAccount): Promise<string> {
    const [existing] = await this.db
      .select({ id: schema.accounts.id })
      .from(schema.accounts)
      .where(eq(schema.accounts.externalId, input.externalId));
    if (existing) {
      await this.db.update(schema.accounts).set({ bankLinkId: input.bankLinkId, closed: false }).where(eq(schema.accounts.id, existing.id));
      return existing.id;
    }
    const accountId = id();
    await this.db.insert(schema.accounts).values({ id: accountId, type: 'current', ...input });
    return accountId;
  }

  async updateAccount(accountId: string, changes: UpdateAccountInput): Promise<Account> {
    if (changes.onBudget && (await this.transferCategory(accountId)) !== TRANSFER_CATEGORY_ID) {
      throw new BadRequestError('Money put in this pot counts as spent, so it can’t be in the budget too');
    }
    const updated = await this.db
      .update(schema.accounts)
      .set(changes)
      .where(eq(schema.accounts.id, accountId))
      .returning({ id: schema.accounts.id });
    if (updated.length === 0) throw new NotFoundError('Account', accountId);
    return this.getAccount(accountId);
  }

  /** Deletes an account and its transactions, and the bank link if nothing else uses it. */
  async deleteAccount(accountId: string): Promise<void> {
    // Its pots' accounts go with it, each like any other account.
    for (const pot of (await this.potAccounts(accountId)).values()) await this.deleteAccount(pot.id);
    // Transfers to the account lose their other side, so they need a category again.
    await this.db
      .update(schema.transactions)
      .set({ categoryId: null, categoryByHand: false, transferAccountId: null, transferId: null })
      .where(eq(schema.transactions.transferAccountId, accountId));
    // So do splits with a part moving money to it.
    const split = await this.db
      .selectDistinct({ id: schema.transactionSplits.transactionId })
      .from(schema.transactionSplits)
      .where(eq(schema.transactionSplits.transferAccountId, accountId));
    for (const row of split) await this.undoSplit(row.id);
    // A rule that moves money to it would have nowhere to send it.
    await this.db.delete(schema.rules).where(eq(schema.rules.transferAccountId, accountId));
    const deleted = await this.db
      .delete(schema.accounts)
      .where(eq(schema.accounts.id, accountId))
      .returning({ id: schema.accounts.id, bankLinkId: schema.accounts.bankLinkId });
    if (deleted.length === 0) throw new NotFoundError('Account', accountId);
    await this.dropUnusedLink((deleted[0] as { bankLinkId: string | null }).bankLinkId);
  }

  /**
   * Moves a newly linked bank account's link onto an account that synced
   * before, such as one from an import, and deletes the new one with what it
   * imported. The older account keeps its history and syncs on from its last
   * sync, so nothing comes in twice. For banks that give an account a new id
   * each time it's linked.
   */
  async moveBankLink(fromAccountId: string, toAccountId: string): Promise<void> {
    if (fromAccountId === toAccountId) throw new BadRequestError('Choose another account');
    const [from] = await this.db.select().from(schema.accounts).where(eq(schema.accounts.id, fromAccountId));
    const [to] = await this.db.select().from(schema.accounts).where(eq(schema.accounts.id, toAccountId));
    if (!from) throw new NotFoundError('Account', fromAccountId);
    if (!to) throw new NotFoundError('Account', toAccountId);
    if (from.bankLinkId === null) throw new BadRequestError('Only an account linked to a bank can be combined with another');
    if (to.bankLinkId !== null || to.lastSyncedAt === null) {
      throw new BadRequestError('Combine it with an account that synced with a bank before and isn’t linked now');
    }
    // The bank's account id is unique, so it comes off the new account first.
    await this.db.update(schema.accounts).set({ externalId: null }).where(eq(schema.accounts.id, from.id));
    await this.db
      .update(schema.accounts)
      .set({ bankLinkId: from.bankLinkId, externalId: from.externalId, closed: false })
      .where(eq(schema.accounts.id, to.id));
    await this.deleteAccount(from.id);
  }

  /** Forgets a bank link, and its stored access, once no account uses it. */
  protected async dropUnusedLink(linkId: string | null): Promise<void> {
    if (linkId === null) return;
    const [used] = await this.db
      .select({ id: schema.accounts.id })
      .from(schema.accounts)
      .where(eq(schema.accounts.bankLinkId, linkId))
      .limit(1);
    if (!used) await this.db.delete(schema.bankLinks).where(eq(schema.bankLinks.id, linkId));
  }

  async linkedAccounts(): Promise<LinkedAccount[]> {
    const rows = await this.db
      .select({
        id: schema.accounts.id,
        externalId: schema.accounts.externalId,
        bankLinkId: schema.bankLinks.id,
        lastSyncedAt: schema.accounts.lastSyncedAt,
        provider: schema.bankLinks.provider,
      })
      .from(schema.accounts)
      .innerJoin(schema.bankLinks, eq(schema.accounts.bankLinkId, schema.bankLinks.id))
      // A pot's account isn't synced by itself: it comes in with the account it belongs to.
      .where(and(eq(schema.accounts.closed, false), sql`${schema.accounts.externalId} is not null`, isNull(schema.accounts.potOf)));
    return rows.map((row) => ({ ...row, lastSyncedAt: toIso(row.lastSyncedAt) })) as LinkedAccount[];
  }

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

  /** Which of these bank ids an account already has a transaction for. */
  async knownImports(accountId: string, importIds: readonly string[]): Promise<Set<string>> {
    if (importIds.length === 0) return new Set();
    const rows = await this.db
      .select({ importId: schema.transactions.importId })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), inArray(schema.transactions.importId, [...importIds])));
    return new Set(rows.map((row) => row.importId as string));
  }

  /** The date of an account's first transaction, or `otherwise` if it has none. */
  async firstDate(accountId: string, otherwise: string): Promise<string> {
    const [earliest] = await this.db
      .select({ date: schema.transactions.date })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), ON_BOOKS))
      .orderBy(asc(schema.transactions.date))
      .limit(1);
    return earliest?.date ?? otherwise;
  }

  async markSynced(accountId: string, at: string, bankBalance: number | null = null): Promise<void> {
    await this.db
      .update(schema.accounts)
      .set({ lastSyncedAt: at, ...(bankBalance === null ? {} : { bankBalance }) })
      .where(eq(schema.accounts.id, accountId));
  }

  /**
   * Makes an account's balance match what its bank last reported, with a
   * "Balance adjustment" dated today that goes to (or comes out of) Ready to Assign.
   */
  async reconcileAccount(accountId: string, today: string): Promise<Account> {
    const account = await this.getAccount(accountId);
    if (account.bankBalance === null) throw new BadRequestError('The bank hasn’t reported a balance for this account');
    const difference = account.bankBalance - account.balance;
    if (difference !== 0) {
      await this.db.insert(schema.transactions).values({
        id: id(),
        accountId,
        date: today,
        amount: difference,
        payee: 'Balance adjustment',
        memo: 'To match the bank',
        categoryId: INCOME_CATEGORY_ID,
        source: 'manual',
      });
    }
    return this.getAccount(accountId);
  }

  async createBankLink(link: NewBankLink): Promise<BankLink> {
    const [row] = (await this.db.insert(schema.bankLinks).values(link).returning()) as [BankLink];
    return row;
  }

  async getBankLink(linkId: string): Promise<BankLink> {
    const [row] = await this.db.select().from(schema.bankLinks).where(eq(schema.bankLinks.id, linkId));
    if (!row) throw new NotFoundError('Bank link', linkId);
    return row;
  }

  async updateBankLink(linkId: string, changes: Partial<NewBankLink>): Promise<void> {
    await this.db.update(schema.bankLinks).set(changes).where(eq(schema.bankLinks.id, linkId));
  }

  /** A link's stored (encrypted) OAuth tokens, or null if it has none. */
  async getBankToken(linkId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ encrypted: schema.bankTokens.encrypted })
      .from(schema.bankTokens)
      .where(eq(schema.bankTokens.bankLinkId, linkId));
    return row?.encrypted ?? null;
  }

  async saveBankToken(linkId: string, encrypted: string): Promise<void> {
    await this.db
      .insert(schema.bankTokens)
      .values({ bankLinkId: linkId, encrypted })
      .onConflictDoUpdate({ target: schema.bankTokens.bankLinkId, set: { encrypted, updatedAt: sql`now()` } });
  }
}
