import {
  RESERVED_CATEGORY_IDS,
  SPLIT_CATEGORY_ID,
  type Split,
  type BankProviderId,
  INCOME_CATEGORY_ID,
  type Account,
  type Assignment,
  type BudgetInput,
  type Category,
  type CategoryGroup,
  type CategoryTarget,
  type CreateAccountInput,
  type CreateTransactionInput,
  type Month,
  type IsoDate,
  monthOf,
  type RecurringInput,
  type RecurringTransaction,
  type Rule,
  type RuleInput,
  type Transaction,
  type UpdateAccountInput,
  type UpdateCategoryInput,
  type UpdateGroupInput,
  type UpdateRecurringInput,
  type UpdateRuleInput,
  type UpdateTransactionInput,
} from '@budget/core';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, like, lt, sql, type SQL } from 'drizzle-orm';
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
  recurringId?: string | null;
}

export interface TransactionFilter {
  accountId?: string;
  month?: Month;
  uncategorised?: boolean;
  recurringId?: string;
}

export interface TransactionPage {
  items: Transaction[];
  /** Pass back as `cursor` for the next page; null on the last page. */
  nextCursor: string | null;
}

/** The import id of the transaction that holds a linked account's opening balance. */
export const STARTING_BALANCE_ID = 'starting-balance';

export interface PotTransferRecord {
  id: string;
  potId: string;
  /** Positive moved money into the pot, negative took it out. */
  amount: number;
  dedupeId: string;
  status: 'done' | 'failed';
  error: string | null;
  createdAt: string;
}

/** What automation decided for one transaction. */
export interface TransactionLinks {
  id: string;
  categoryId: string | null;
  recurringId: string | null;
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
    recurringId: row.recurringId,
    splits: [],
  };
}

const NEWEST_FIRST = [desc(schema.transactions.date), desc(schema.transactions.createdAt), desc(schema.transactions.id)];

const encodeCursor = (parts: [string, string, string]) => Buffer.from(JSON.stringify(parts)).toString('base64url');

function decodeCursor(cursor: string): [string, string, string] {
  try {
    const parts = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown;
    if (Array.isArray(parts) && parts.length === 3 && parts.every((part) => typeof part === 'string')) {
      return parts as [string, string, string];
    }
  } catch {
    // Fall through to the error below.
  }
  throw new BadRequestError('That page link is no longer valid');
}

const TABLE_NAMES = new Map<unknown, string>([
  [schema.rules, 'Rule'],
  [schema.recurringTransactions, 'Scheduled transaction'],
  [schema.categoryGroups, 'Category group'],
  [schema.categories, 'Category'],
]);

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
    const group = { id: id(), name, sortOrder: Number(next), potId: null };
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
    const category = { id: id(), groupId, name, sortOrder: Number(next), hidden: false, potId: null };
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

  /** Deletes a category. Its transactions become uncategorised, split ones included. */
  async deleteCategory(categoryId: string): Promise<void> {
    // A split with a part in this category no longer adds up, so it's undone.
    const split = await this.db
      .selectDistinct({ id: schema.transactionSplits.transactionId })
      .from(schema.transactionSplits)
      .where(eq(schema.transactionSplits.categoryId, categoryId));
    if (split.length > 0) {
      const ids = split.map((row) => row.id);
      await this.db.delete(schema.transactionSplits).where(inArray(schema.transactionSplits.transactionId, ids));
      await this.db.update(schema.transactions).set({ categoryId: null }).where(inArray(schema.transactions.id, ids));
    }
    await this.db
      .update(schema.transactions)
      .set({ categoryId: null })
      .where(eq(schema.transactions.categoryId, categoryId));
    await this.db.delete(schema.rules).where(eq(schema.rules.categoryId, categoryId));
    await this.db
      .update(schema.recurringTransactions)
      .set({ categoryId: null })
      .where(eq(schema.recurringTransactions.categoryId, categoryId));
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

  async requireCategory(categoryId: string | null | undefined, allowReserved: boolean): Promise<void> {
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

  async listTargets(): Promise<CategoryTarget[]> {
    return this.db.select().from(schema.categoryTargets);
  }

  /** Sets a category's target from a month on, until a later one; null ends it from that month. */
  async setTarget(month: Month, categoryId: string, amount: number | null): Promise<CategoryTarget> {
    await this.requireCategory(categoryId, false);
    await this.db
      .insert(schema.categoryTargets)
      .values({ categoryId, month, amount })
      .onConflictDoUpdate({ target: [schema.categoryTargets.categoryId, schema.categoryTargets.month], set: { amount } });
    return { categoryId, month, amount };
  }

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

  /** Deletes an account and its transactions, and the bank link if nothing else uses it. */
  async deleteAccount(accountId: string): Promise<void> {
    const deleted = await this.db
      .delete(schema.accounts)
      .where(eq(schema.accounts.id, accountId))
      .returning({ id: schema.accounts.id, bankLinkId: schema.accounts.bankLinkId });
    if (deleted.length === 0) throw new NotFoundError('Account', accountId);
    await this.dropUnusedLink((deleted[0] as { bankLinkId: string | null }).bankLinkId);
  }

  /**
   * Stops an account syncing with its bank. It stays, with its transactions,
   * as a manual account; linking the same bank account again picks it back up.
   */
  async unlinkAccount(accountId: string): Promise<Account> {
    const [account] = await this.db
      .select({ bankLinkId: schema.accounts.bankLinkId })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId));
    if (!account) throw new NotFoundError('Account', accountId);
    await this.db.update(schema.accounts).set({ bankLinkId: null }).where(eq(schema.accounts.id, accountId));
    await this.dropUnusedLink(account.bankLinkId);
    return this.getAccount(accountId);
  }

  /** Forgets a bank link, and its stored access, once no account uses it. */
  private async dropUnusedLink(linkId: string | null): Promise<void> {
    if (linkId === null) return;
    const [used] = await this.db.select({ id: schema.accounts.id }).from(schema.accounts).where(eq(schema.accounts.bankLinkId, linkId)).limit(1);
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
      .where(and(eq(schema.accounts.closed, false), sql`${schema.accounts.externalId} is not null`));
    return rows.map((row) => ({ ...row, lastSyncedAt: toIso(row.lastSyncedAt) })) as LinkedAccount[];
  }

  async markSynced(accountId: string, at: string): Promise<void> {
    await this.db.update(schema.accounts).set({ lastSyncedAt: at }).where(eq(schema.accounts.id, accountId));
  }

  // Transactions

  private transactionConditions(filter: TransactionFilter): SQL[] {
    const conditions: SQL[] = [];
    if (filter.accountId) conditions.push(eq(schema.transactions.accountId, filter.accountId));
    if (filter.month) conditions.push(like(schema.transactions.date, `${filter.month}-%`));
    if (filter.uncategorised) conditions.push(isNull(schema.transactions.categoryId));
    if (filter.recurringId) conditions.push(eq(schema.transactions.recurringId, filter.recurringId));
    return conditions;
  }

  async listTransactions(filter: TransactionFilter = {}): Promise<Transaction[]> {
    const conditions = this.transactionConditions(filter);
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(...conditions))
      .orderBy(...NEWEST_FIRST);
    return rows.map(toTransaction);
  }

  /**
   * One page of transactions, newest first. The cursor marks the last row of
   * the previous page, so pages stay stable while new transactions arrive.
   */
  async pageTransactions(filter: TransactionFilter, limit: number, cursor?: string): Promise<TransactionPage> {
    const conditions = this.transactionConditions(filter);
    if (cursor) {
      const [date, createdAt, rowId] = decodeCursor(cursor);
      conditions.push(
        sql`(${schema.transactions.date}, ${schema.transactions.createdAt}, ${schema.transactions.id}) < (${date}, ${createdAt}::timestamptz, ${rowId})`,
      );
    }
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(...conditions))
      .orderBy(...NEWEST_FIRST)
      .limit(limit + 1);
    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    return {
      items: await this.withSplits(items.map(toTransaction)),
      nextCursor: rows.length > limit && last ? encodeCursor([last.date, last.createdAt, last.id]) : null,
    };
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

  /** Fills in the parts of split transactions. */
  private async withSplits(transactions: Transaction[]): Promise<Transaction[]> {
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
        .map(({ categoryId, amount }) => ({ categoryId, amount })),
    }));
  }

  /**
   * Splits a transaction across categories. The parts must add up to its
   * amount. An empty list undoes a split, leaving it uncategorised.
   */
  async splitTransaction(transactionId: string, splits: readonly Split[]): Promise<Transaction> {
    const [existing] = await this.db.select().from(schema.transactions).where(eq(schema.transactions.id, transactionId));
    if (!existing) throw new NotFoundError('Transaction', transactionId);
    if (splits.length > 0 && splits.reduce((total, split) => total + split.amount, 0) !== existing.amount) {
      throw new BadRequestError('The parts of a split must add up to the transaction’s amount');
    }
    for (const split of splits) await this.requireCategory(split.categoryId, true);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    if (splits.length > 0) {
      await this.db.insert(schema.transactionSplits).values(
        splits.map((split, index) => ({ id: id(), transactionId, ...split, sortOrder: index })),
      );
    }
    const [row] = (await this.db
      .update(schema.transactions)
      .set({ categoryId: splits.length > 0 ? SPLIT_CATEGORY_ID : null })
      .where(eq(schema.transactions.id, transactionId))
      .returning()) as [TransactionRow];
    return (await this.withSplits([toTransaction(row)]))[0] as Transaction;
  }

  async updateTransaction(transactionId: string, changes: UpdateTransactionInput): Promise<Transaction> {
    await this.requireCategory(changes.categoryId, true);
    if (changes.amount !== undefined && changes.categoryId === undefined) {
      const [current] = await this.db
        .select({ amount: schema.transactions.amount, categoryId: schema.transactions.categoryId })
        .from(schema.transactions)
        .where(eq(schema.transactions.id, transactionId));
      if (current?.categoryId === SPLIT_CATEGORY_ID && current.amount !== changes.amount) {
        throw new BadRequestError('Undo the split before changing the amount, so the parts still add up.');
      }
    }
    // Giving a split transaction one category undoes the split.
    if (changes.categoryId !== undefined) {
      await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    }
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
      .where(
        sql`${schema.transactions.categoryId} is not null and ${schema.transactions.categoryId} <> ${SPLIT_CATEGORY_ID} and ${schema.transactions.payee} <> ''`,
      )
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
   */
  async importTransactions(accountId: string, imported: readonly ImportedTransaction[]): Promise<number> {
    return (await this.importNew(accountId, imported)).length;
  }

  /**
   * Inserts bank transactions, skipping any already imported, and returns the
   * import ids of the new ones. Rows go in batches: a year of history in one
   * statement overflows Drizzle's query builder.
   */
  async importNew(accountId: string, imported: readonly ImportedTransaction[]): Promise<string[]> {
    const added: string[] = [];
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
            recurringId: transaction.recurringId ?? null,
          })),
        )
        .onConflictDoNothing({ target: [schema.transactions.accountId, schema.transactions.importId] })
        .returning({ importId: schema.transactions.importId });
      added.push(...inserted.map((row) => row.importId as string));
    }
    return added;
  }

  /** Saves new categories and recurring links worked out by the rules. */
  async saveLinks(links: readonly TransactionLinks[]): Promise<void> {
    for (const { id: transactionId, categoryId, recurringId } of links) {
      await this.db.update(schema.transactions).set({ categoryId, recurringId }).where(eq(schema.transactions.id, transactionId));
    }
  }

  async unlinkRecurring(recurringId: string): Promise<void> {
    await this.db
      .update(schema.transactions)
      .set({ recurringId: null })
      .where(eq(schema.transactions.recurringId, recurringId));
  }

  /** Every transaction linked to a recurring transaction, newest first. */
  async recurringMatches(): Promise<Transaction[]> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(isNotNull(schema.transactions.recurringId))
      .orderBy(desc(schema.transactions.date), desc(schema.transactions.createdAt));
    return rows.map(toTransaction);
  }

  // Rules

  async listRules(): Promise<Rule[]> {
    return this.db.select().from(schema.rules).orderBy(asc(schema.rules.sortOrder), asc(schema.rules.id));
  }

  async createRule(input: RuleInput): Promise<Rule> {
    await this.requireCategory(input.categoryId, true);
    const [{ next }] = (await this.db
      .select({ next: sql<number>`coalesce(max(${schema.rules.sortOrder}), 0) + 1` })
      .from(schema.rules)) as [{ next: number }];
    const [rule] = (await this.db
      .insert(schema.rules)
      .values({ id: id(), ...input, sortOrder: Number(next) })
      .returning()) as [Rule];
    return rule;
  }

  async updateRule(ruleId: string, changes: UpdateRuleInput): Promise<Rule> {
    await this.requireCategory(changes.categoryId, true);
    const [rule] = await this.db.update(schema.rules).set(changes).where(eq(schema.rules.id, ruleId)).returning();
    if (!rule) throw new NotFoundError('Rule', ruleId);
    return rule;
  }

  async deleteRule(ruleId: string): Promise<void> {
    const deleted = await this.db.delete(schema.rules).where(eq(schema.rules.id, ruleId)).returning({ id: schema.rules.id });
    if (deleted.length === 0) throw new NotFoundError('Rule', ruleId);
  }

  /** Puts rules in the order given. Rules left out keep their place after the listed ones. */
  async reorderRules(ids: readonly string[]): Promise<Rule[]> {
    await this.reorder(schema.rules, ids);
    return this.listRules();
  }

  // Recurring transactions

  async listRecurring(): Promise<RecurringTransaction[]> {
    return this.db
      .select()
      .from(schema.recurringTransactions)
      .orderBy(asc(schema.recurringTransactions.sortOrder), asc(schema.recurringTransactions.id));
  }

  async createRecurring(input: RecurringInput): Promise<RecurringTransaction> {
    await this.requireCategory(input.categoryId, true);
    const [{ next }] = (await this.db
      .select({ next: sql<number>`coalesce(max(${schema.recurringTransactions.sortOrder}), 0) + 1` })
      .from(schema.recurringTransactions)) as [{ next: number }];
    const [row] = (await this.db
      .insert(schema.recurringTransactions)
      .values({ id: id(), ...input, sortOrder: Number(next) })
      .returning()) as [RecurringTransaction];
    return row;
  }

  async updateRecurring(recurringId: string, changes: UpdateRecurringInput): Promise<RecurringTransaction> {
    await this.requireCategory(changes.categoryId, true);
    const [row] = await this.db
      .update(schema.recurringTransactions)
      .set(changes)
      .where(eq(schema.recurringTransactions.id, recurringId))
      .returning();
    if (!row) throw new NotFoundError('Recurring transaction', recurringId);
    return row;
  }

  async deleteRecurring(recurringId: string): Promise<void> {
    const deleted = await this.db
      .delete(schema.recurringTransactions)
      .where(eq(schema.recurringTransactions.id, recurringId))
      .returning({ id: schema.recurringTransactions.id });
    if (deleted.length === 0) throw new NotFoundError('Recurring transaction', recurringId);
  }

  async reorderRecurring(ids: readonly string[]): Promise<RecurringTransaction[]> {
    await this.reorder(schema.recurringTransactions, ids);
    return this.listRecurring();
  }

  async reorderGroups(ids: readonly string[]): Promise<CategoryGroup[]> {
    await this.reorder(schema.categoryGroups, ids);
    return this.listGroups();
  }

  /** Puts categories in the order given. Each group lists its own in this order. */
  async reorderCategories(ids: readonly string[]): Promise<Category[]> {
    await this.reorder(schema.categories, ids);
    return this.listCategories();
  }

  private async reorder(
    table: typeof schema.rules | typeof schema.recurringTransactions | typeof schema.categoryGroups | typeof schema.categories,
    ids: readonly string[],
  ) {
    const rows = await this.db.select({ id: table.id }).from(table).orderBy(asc(table.sortOrder), asc(table.id));
    const known = new Set(rows.map((row) => row.id));
    const unknown = ids.find((candidate) => !known.has(candidate));
    if (unknown) throw new NotFoundError(TABLE_NAMES.get(table) as string, unknown);
    const order = [...new Set(ids)];
    for (const row of rows) if (!order.includes(row.id)) order.push(row.id);
    for (const [index, rowId] of order.entries()) {
      await this.db.update(table).set({ sortOrder: index + 1 }).where(eq(table.id, rowId));
    }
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

  // Settings

  async getSetting<T>(key: string): Promise<T | null> {
    const [row] = await this.db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, key));
    return (row?.value as T | undefined) ?? null;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    await this.db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  }

  // Pot transfers

  async recordPotTransfer(transfer: Omit<PotTransferRecord, 'id' | 'createdAt'>): Promise<PotTransferRecord> {
    const [row] = await this.db
      .insert(schema.potTransfers)
      .values({ id: id(), ...transfer })
      .returning();
    return row as PotTransferRecord;
  }

  /** The most recent transfers, newest first. */
  async recentPotTransfers(limit: number): Promise<PotTransferRecord[]> {
    return (await this.db
      .select()
      .from(schema.potTransfers)
      .orderBy(desc(schema.potTransfers.createdAt), desc(schema.potTransfers.id))
      .limit(limit)) as PotTransferRecord[];
  }

  // Repairs

  /** Removes bank transactions with a payee, returning how many went. */
  async deleteImportedByPayee(accountId: string, payee: string): Promise<number> {
    const deleted = await this.db
      .delete(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.source, 'bank'), eq(schema.transactions.payee, payee)))
      .returning({ id: schema.transactions.id });
    return deleted.length;
  }

  /** Changes an account's starting balance by an amount, so its balance matches the bank's. */
  async adjustStartingBalance(accountId: string, by: number, today: string): Promise<void> {
    const where = and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.importId, STARTING_BALANCE_ID));
    const [existing] = await this.db.select().from(schema.transactions).where(where);
    if (existing) {
      await this.db.update(schema.transactions).set({ amount: existing.amount + by }).where(where);
      return;
    }
    const [earliest] = await this.db
      .select({ date: schema.transactions.date })
      .from(schema.transactions)
      .where(eq(schema.transactions.accountId, accountId))
      .orderBy(asc(schema.transactions.date))
      .limit(1);
    await this.importTransactions(accountId, [
      {
        importId: STARTING_BALANCE_ID,
        date: earliest?.date ?? today,
        amount: by,
        payee: 'Starting balance',
        memo: '',
        categoryId: INCOME_CATEGORY_ID,
      },
    ]);
  }

  // Budget

  /**
   * The month budgeting starts: the first month anything was assigned in, or
   * this month if nothing has been. Imported history before then isn't
   * budgeted month by month: it only adds up to what you started with.
   */
  async budgetStart(today: IsoDate): Promise<Month> {
    const [row] = await this.db.select({ month: sql<string | null>`min(${schema.assignments.month})` }).from(schema.assignments);
    const current = monthOf(today);
    return row?.month && row.month < current ? row.month : current;
  }

  /**
   * Everything the budget maths needs. Spending before the budget starts
   * would otherwise show as years of overspending, so it is folded, with
   * everything else before the start, into one opening amount of income.
   */
  async budgetInput(today: IsoDate): Promise<BudgetInput> {
    const start = await this.budgetStart(today);
    const from = `${start}-01`;
    const onBudget = eq(schema.accounts.onBudget, true);
    const [groups, categories, assignments, targets, whole, parts, [before]] = await Promise.all([
      this.listGroups(),
      this.listCategories(),
      this.listAssignments(),
      this.listTargets(),
      // Summed per month and category in the database, so the budget never loads every transaction.
      this.db
        .select({
          month: sql<string>`substr(${schema.transactions.date}, 1, 7)`.as('month'),
          categoryId: schema.transactions.categoryId,
          amount: sql<string>`sum(${schema.transactions.amount})`,
          count: sql<string>`count(*)`,
        })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(
          and(onBudget, gte(schema.transactions.date, from), sql`${schema.transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`),
        )
        .groupBy(sql`month`, schema.transactions.categoryId),
      // The parts of split transactions count towards their own categories.
      this.db
        .select({
          month: sql<string>`substr(${schema.transactions.date}, 1, 7)`.as('month'),
          categoryId: schema.transactionSplits.categoryId,
          amount: sql<string>`sum(${schema.transactionSplits.amount})`,
          count: sql<string>`count(*)`,
        })
        .from(schema.transactionSplits)
        .innerJoin(schema.transactions, eq(schema.transactionSplits.transactionId, schema.transactions.id))
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(onBudget, gte(schema.transactions.date, from)))
        .groupBy(sql`month`, schema.transactionSplits.categoryId),
      this.db
        .select({ amount: sql<string | null>`sum(${schema.transactions.amount})` })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(onBudget, lt(schema.transactions.date, from))),
    ]);
    const opening = Number(before?.amount ?? 0);
    const rows = [...whole, ...parts];
    if (opening !== 0) rows.push({ month: start, categoryId: INCOME_CATEGORY_ID, amount: String(opening), count: '1' });
    return {
      groups,
      categories,
      assignments,
      targets,
      transactions: rows.map((row) => ({
        date: `${row.month}-01`,
        categoryId: row.categoryId,
        amount: Number(row.amount),
        count: Number(row.count),
      })),
    };
  }
}
