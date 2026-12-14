import {
  RESERVED_CATEGORY_IDS,
  type BankProviderId,
  INCOME_CATEGORY_ID,
  type Account,
  type Assignment,
  type BudgetInput,
  type Category,
  type CategoryGroup,
  type CreateAccountInput,
  type CreateTransactionInput,
  type Month,
  type Transaction,
  type UpdateAccountInput,
  type UpdateCategoryInput,
  type UpdateGroupInput,
  type UpdateTransactionInput,
} from '@budget/core';
import { and, asc, desc, eq, isNull, like, sql, type SQL } from 'drizzle-orm';
import type { Database } from './db/client.ts';
import * as schema from './db/schema.ts';
import { BadRequestError, NotFoundError } from './errors.ts';

export type BankLink = typeof schema.bankLinks.$inferSelect;
export type NewBankLink = typeof schema.bankLinks.$inferInsert;
type AccountRow = typeof schema.accounts.$inferSelect;
type TransactionRow = typeof schema.transactions.$inferSelect;

export interface ImportedTransaction {
  importId: string;
  date: string;
  amount: number;
  payee: string;
  memo: string;
  categoryId?: string | null;
}

export interface TransactionFilter {
  accountId?: string;
  month?: Month;
  uncategorised?: boolean;
}

export interface LinkedAccount {
  id: string;
  externalId: string;
  bankLinkId: string;
  lastSyncedAt: string | null;
  provider: BankProviderId;
}

export interface NewLinkedAccount {
  name: string;
  currency: string;
  bankLinkId: string;
  externalId: string;
}

const id = () => crypto.randomUUID();

/** Postgres returns timestamps like "2026-12-14 18:31:59.9+00"; convert them to ISO 8601. */
function toIso(value: string | null): string | null {
  return value === null ? null : new Date(value.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')).toISOString();
}

function toTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    accountId: row.accountId,
    date: row.date,
    amount: row.amount,
    payee: row.payee,
    memo: row.memo,
    categoryId: row.categoryId,
    source: row.source,
  };
}

/** All reads and writes of budget data go through here. */
const IMPORT_BATCH = 200;

export class Repository {
  constructor(private readonly db: Database) {}

  // Category groups

  async listGroups(): Promise<CategoryGroup[]> {
    return this.db.select().from(schema.categoryGroups).orderBy(asc(schema.categoryGroups.sortOrder));
  }

  async createGroup(name: string): Promise<CategoryGroup> {
    const [{ next }] = (await this.db
      .select({ next: sql<number>`coalesce(max(${schema.categoryGroups.sortOrder}), 0) + 1` })
      .from(schema.categoryGroups)) as [{ next: number }];
    const group = { id: id(), name, sortOrder: Number(next) };
    await this.db.insert(schema.categoryGroups).values(group);
    return group;
  }

  async updateGroup(groupId: string, changes: UpdateGroupInput): Promise<CategoryGroup> {
    const [group] = await this.db
      .update(schema.categoryGroups)
      .set(changes)
      .where(eq(schema.categoryGroups.id, groupId))
      .returning();
    if (!group) throw new NotFoundError('Category group', groupId);
    return group;
  }

  async deleteGroup(groupId: string): Promise<void> {
    const categories = await this.db
      .select({ id: schema.categories.id })
      .from(schema.categories)
      .where(eq(schema.categories.groupId, groupId));
    for (const category of categories) {
      await this.deleteCategory(category.id);
    }
    const deleted = await this.db
      .delete(schema.categoryGroups)
      .where(eq(schema.categoryGroups.id, groupId))
      .returning({ id: schema.categoryGroups.id });
    if (deleted.length === 0) throw new NotFoundError('Category group', groupId);
  }

  // Categories

  async listCategories(): Promise<Category[]> {
    return this.db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder));
  }

  async createCategory(groupId: string, name: string): Promise<Category> {
    await this.requireGroup(groupId);
    const [{ next }] = (await this.db
      .select({ next: sql<number>`coalesce(max(${schema.categories.sortOrder}), 0) + 1` })
      .from(schema.categories)
      .where(eq(schema.categories.groupId, groupId))) as [{ next: number }];
    const category = { id: id(), groupId, name, sortOrder: Number(next), hidden: false };
    await this.db.insert(schema.categories).values(category);
    return category;
  }

  async updateCategory(categoryId: string, changes: UpdateCategoryInput): Promise<Category> {
    if (changes.groupId) await this.requireGroup(changes.groupId);
    const [category] = await this.db
      .update(schema.categories)
      .set(changes)
      .where(eq(schema.categories.id, categoryId))
      .returning();
    if (!category) throw new NotFoundError('Category', categoryId);
    return category;
  }

  /** Deletes a category. Its transactions become uncategorised. */
  async deleteCategory(categoryId: string): Promise<void> {
    await this.db
      .update(schema.transactions)
      .set({ categoryId: null })
      .where(eq(schema.transactions.categoryId, categoryId));
    const deleted = await this.db
      .delete(schema.categories)
      .where(eq(schema.categories.id, categoryId))
      .returning({ id: schema.categories.id });
    if (deleted.length === 0) throw new NotFoundError('Category', categoryId);
  }

  private async requireGroup(groupId: string): Promise<void> {
    const [group] = await this.db
      .select({ id: schema.categoryGroups.id })
      .from(schema.categoryGroups)
      .where(eq(schema.categoryGroups.id, groupId));
    if (!group) throw new NotFoundError('Category group', groupId);
  }

  private async requireCategory(categoryId: string | null | undefined, allowReserved: boolean): Promise<void> {
    if (categoryId == null) return;
    if ((RESERVED_CATEGORY_IDS as readonly string[]).includes(categoryId)) {
      if (allowReserved) return;
      throw new BadRequestError(`Money cannot be assigned to "${categoryId}"`);
    }
    const [category] = await this.db
      .select({ id: schema.categories.id })
      .from(schema.categories)
      .where(eq(schema.categories.id, categoryId));
    if (!category) throw new NotFoundError('Category', categoryId);
  }

  // Assignments

  async listAssignments(): Promise<Assignment[]> {
    return this.db.select().from(schema.assignments);
  }

  async getAssigned(month: Month, categoryId: string): Promise<number> {
    const [row] = await this.db
      .select({ amount: schema.assignments.amount })
      .from(schema.assignments)
      .where(and(eq(schema.assignments.month, month), eq(schema.assignments.categoryId, categoryId)));
    return row?.amount ?? 0;
  }

  /** Sets how much is assigned to a category in a month. */
  async assign(month: Month, categoryId: string, amount: number): Promise<Assignment> {
    await this.requireCategory(categoryId, false);
    if (amount === 0) {
      await this.db
        .delete(schema.assignments)
        .where(and(eq(schema.assignments.month, month), eq(schema.assignments.categoryId, categoryId)));
    } else {
      await this.db
        .insert(schema.assignments)
        .values({ month, categoryId, amount })
        .onConflictDoUpdate({ target: [schema.assignments.month, schema.assignments.categoryId], set: { amount } });
    }
    return { month, categoryId, amount };
  }

  /** Moves assigned money from one category to another within a month. */
  async moveMoney(month: Month, fromCategoryId: string, toCategoryId: string, amount: number): Promise<void> {
    await this.requireCategory(fromCategoryId, false);
    await this.requireCategory(toCategoryId, false);
    await this.assign(month, fromCategoryId, (await this.getAssigned(month, fromCategoryId)) - amount);
    await this.assign(month, toCategoryId, (await this.getAssigned(month, toCategoryId)) + amount);
  }

  // Accounts

  async listAccounts(): Promise<Account[]> {
    const rows = await this.db
      .select({
        account: schema.accounts,
        link: schema.bankLinks,
        balance: sql<string>`coalesce((select sum(${schema.transactions.amount}) from ${schema.transactions} where ${schema.transactions.accountId} = ${schema.accounts.id}), 0)`,
      })
      .from(schema.accounts)
      .leftJoin(schema.bankLinks, eq(schema.accounts.bankLinkId, schema.bankLinks.id))
      .orderBy(asc(schema.accounts.createdAt), asc(schema.accounts.name));
    return rows.map(({ account, link, balance }) => this.toAccount(account, link, Number(balance)));
  }

  async getAccount(accountId: string): Promise<Account> {
    const account = (await this.listAccounts()).find((candidate) => candidate.id === accountId);
    if (!account) throw new NotFoundError('Account', accountId);
    return account;
  }

  private toAccount(row: AccountRow, link: BankLink | null, balance: number): Account {
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      onBudget: row.onBudget,
      closed: row.closed,
      currency: row.currency,
      balance,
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
      await this.db
        .update(schema.accounts)
        .set({ bankLinkId: input.bankLinkId, closed: false })
        .where(eq(schema.accounts.id, existing.id));
      return existing.id;
    }
    const accountId = id();
    await this.db.insert(schema.accounts).values({ id: accountId, type: 'current', ...input });
    return accountId;
  }

  async updateAccount(accountId: string, changes: UpdateAccountInput): Promise<Account> {
    const updated = await this.db
      .update(schema.accounts)
      .set(changes)
      .where(eq(schema.accounts.id, accountId))
      .returning({ id: schema.accounts.id });
    if (updated.length === 0) throw new NotFoundError('Account', accountId);
    return this.getAccount(accountId);
  }

  async deleteAccount(accountId: string): Promise<void> {
    const deleted = await this.db
      .delete(schema.accounts)
      .where(eq(schema.accounts.id, accountId))
      .returning({ id: schema.accounts.id });
    if (deleted.length === 0) throw new NotFoundError('Account', accountId);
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
      .where(and(eq(schema.accounts.closed, false), sql`${schema.accounts.externalId} is not null`));
    return rows.map((row) => ({ ...row, lastSyncedAt: toIso(row.lastSyncedAt) })) as LinkedAccount[];
  }

  async markSynced(accountId: string, at: string): Promise<void> {
    await this.db.update(schema.accounts).set({ lastSyncedAt: at }).where(eq(schema.accounts.id, accountId));
  }

  // Transactions

  async listTransactions(filter: TransactionFilter = {}): Promise<Transaction[]> {
    const conditions: SQL[] = [];
    if (filter.accountId) conditions.push(eq(schema.transactions.accountId, filter.accountId));
    if (filter.month) conditions.push(like(schema.transactions.date, `${filter.month}-%`));
    if (filter.uncategorised) conditions.push(isNull(schema.transactions.categoryId));
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(...conditions))
      .orderBy(desc(schema.transactions.date), desc(schema.transactions.createdAt), asc(schema.transactions.id));
    return rows.map(toTransaction);
  }

  async createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    await this.getAccount(input.accountId);
    await this.requireCategory(input.categoryId, true);
    const [row] = (await this.db
      .insert(schema.transactions)
      .values({ id: id(), ...input, source: 'manual' })
      .returning()) as [TransactionRow];
    return toTransaction(row);
  }

  async updateTransaction(transactionId: string, changes: UpdateTransactionInput): Promise<Transaction> {
    await this.requireCategory(changes.categoryId, true);
    const [row] = await this.db
      .update(schema.transactions)
      .set(changes)
      .where(eq(schema.transactions.id, transactionId))
      .returning();
    if (!row) throw new NotFoundError('Transaction', transactionId);
    return toTransaction(row);
  }

  async deleteTransaction(transactionId: string): Promise<void> {
    const deleted = await this.db
      .delete(schema.transactions)
      .where(eq(schema.transactions.id, transactionId))
      .returning({ id: schema.transactions.id });
    if (deleted.length === 0) throw new NotFoundError('Transaction', transactionId);
  }

  /** The category most recently used for each payee, for auto-categorising imports. */
  async payeeCategories(): Promise<Map<string, string>> {
    const rows = await this.db
      .select({ payee: schema.transactions.payee, categoryId: schema.transactions.categoryId })
      .from(schema.transactions)
      .where(sql`${schema.transactions.categoryId} is not null and ${schema.transactions.payee} <> ''`)
      .orderBy(desc(schema.transactions.date), desc(schema.transactions.createdAt));
    const memory = new Map<string, string>();
    for (const row of rows) {
      const key = row.payee.toLowerCase();
      if (!memory.has(key)) memory.set(key, row.categoryId as string);
    }
    return memory;
  }

  /**
   * Inserts bank transactions, skipping any already imported. Returns how many were new.
   * Rows go in batches: a year of history in one statement overflows Drizzle's query builder.
   */
  async importTransactions(accountId: string, imported: readonly ImportedTransaction[]): Promise<number> {
    let count = 0;
    for (let start = 0; start < imported.length; start += IMPORT_BATCH) {
      const inserted = await this.db
        .insert(schema.transactions)
        .values(
          imported.slice(start, start + IMPORT_BATCH).map((transaction) => ({
            id: id(),
            accountId,
            source: 'bank' as const,
            ...transaction,
            categoryId: transaction.categoryId ?? null,
          })),
        )
        .onConflictDoNothing({ target: [schema.transactions.accountId, schema.transactions.importId] })
        .returning({ id: schema.transactions.id });
      count += inserted.length;
    }
    return count;
  }

  // Bank links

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

  // Budget

  async budgetInput(): Promise<BudgetInput> {
    const [groups, categories, assignments, transactions] = await Promise.all([
      this.listGroups(),
      this.listCategories(),
      this.listAssignments(),
      this.db
        .select({
          date: schema.transactions.date,
          amount: schema.transactions.amount,
          categoryId: schema.transactions.categoryId,
        })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(eq(schema.accounts.onBudget, true)),
    ]);
    return { groups, categories, assignments, transactions };
  }
}
