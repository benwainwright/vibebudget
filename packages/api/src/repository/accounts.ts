import { type AccountRow, type BankLink, toIso } from './shared.ts';
import { type Account, type CreateAccountInput, INCOME_CATEGORY_ID, type UpdateAccountInput, TRANSFER_CATEGORY_ID } from '@budget/core';
import * as schema from '../db/schema.ts';
import { sql, eq, asc, and, gte } from 'drizzle-orm';
import { ON_BOOKS, id } from './shared.ts';
import { NotFoundError, BadRequestError } from '../errors.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

type LinkedBank = NonNullable<Account['bank']>;

const toLinkedBank = (account: AccountRow, link: BankLink): LinkedBank => ({
  status: link.status === 'expired' ? 'expired' : 'linked',
  lastSyncedAt: toIso(account.lastSyncedAt),
  accessExpiresAt: toIso(link.accessExpiresAt),
});

const toAccount = (row: AccountRow, link: BankLink | null, balance: number): Account => ({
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
  bank: link && toLinkedBank(row, link),
});

/** Accounts, and what's in them. */
export class AccountsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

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
    return rows.map(({ account, link, balance }) => toAccount(account, link, Number(balance)));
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

  /** Checks the other account of a transfer exists and isn't the one the money is already in. */
  async requireTransferAccount(fromAccountId: string, toAccountId: string): Promise<void> {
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

  async updateAccount(accountId: string, changes: UpdateAccountInput): Promise<Account> {
    if (changes.onBudget && (await this.repository.transfers.transferCategory(accountId)) !== TRANSFER_CATEGORY_ID) {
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
    for (const pot of (await this.repository.pots.potAccounts(accountId)).values()) await this.deleteAccount(pot.id);
    await this.forgetTransfersTo(accountId);
    // A rule that moves money to it would have nowhere to send it.
    await this.db.delete(schema.rules).where(eq(schema.rules.transferAccountId, accountId));
    const [deleted] = await this.db
      .delete(schema.accounts)
      .where(eq(schema.accounts.id, accountId))
      .returning({ bankLinkId: schema.accounts.bankLinkId });
    if (!deleted) throw new NotFoundError('Account', accountId);
    await this.repository.bankLinks.dropUnusedLink(deleted.bankLinkId);
  }

  /** Transfers to an account that's going lose their other side, so they need a category again, and so do splits with a part moving money to it. */
  private async forgetTransfersTo(accountId: string): Promise<void> {
    const { transactions, pendingTransactions, transactionSplits } = schema;
    await this.db
      .update(transactions)
      .set({ categoryId: null, categoryByHand: false, transferAccountId: null, transferId: null })
      .where(eq(transactions.transferAccountId, accountId));
    await this.db
      .update(pendingTransactions)
      .set({ categoryId: null, chosen: false, transferAccountId: null })
      .where(eq(pendingTransactions.transferAccountId, accountId));
    const split = await this.db
      .selectDistinct({ id: transactionSplits.transactionId })
      .from(transactionSplits)
      .where(eq(transactionSplits.transferAccountId, accountId));
    for (const row of split) await this.repository.splits.undoSplit(row.id);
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
}
