import {
  quoteValue,
  RESERVED_CATEGORY_IDS,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  TRANSFER_NEEDS_ACCOUNT,
  RULE_DOES_NOTHING,
  type MergePayeesInput,
  type PayeeSummary,
  addDays,
  canPairByItself,
  pairDistance,
  PAIR_PICK_DAYS,
  type HandEntryInput,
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
  monthRange,
  type RecurringInput,
  type RecurringTransaction,
  type Rule,
  type RuleInput,
  type PendingTransaction,
  type SortOrder,
  type SpendingReport,
  type Transaction,
  type TransactionSort,
  type UpdateAccountInput,
  type UpdateCategoryInput,
  type UpdateGroupInput,
  type UpdateRecurringInput,
  type UpdateRuleInput,
  type UpdateTransactionInput,
  DASHBOARD_SECTIONS,
  type DashboardLayout,
  type DashboardSection,
} from '@budget/core';
import { exportData, importData, type ExportFile, type ImportSummary } from './data-transfer.ts';
import {
  and,
  arrayContains,
  asc,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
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
  /** Makes it a transfer to or from this account once imported. */
  transferAccountId?: string | null;
  /** Money moved between the account and one of its savings pots (`potId`), not spent. */
  potTransfer?: boolean;
  /** The bank's savings pot it was paid from or into. */
  potId?: string | null;
}

export interface TransactionFilter {
  accountId?: string;
  month?: Month;
  uncategorised?: boolean;
  recurringId?: string;
  /** Only transactions with this tag. */
  tag?: string;
  /** Only transactions paid from or into this savings pot. */
  potId?: string;
  /** Only transactions in this category, whole or as part of a split. */
  categoryId?: string;
  /** Only these transactions, such as the ones a search matched. */
  ids?: readonly string[];
}

/** A tag in use, and how many transactions have it. */
export interface TagCount {
  tag: string;
  count: number;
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
  /** The pot's balance just before; null for moves made before it was kept. */
  balanceBefore: number | null;
  status: 'done' | 'failed';
  error: string | null;
  createdAt: string;
  /**
   * The bank took the move but the pot doesn't show it yet, as when a
   * savings pot takes days to pay out. Worked out when read, not stored.
   */
  waiting?: boolean;
}

/** What automation decided for one transaction. */
/** Picks out a pending payment. */
export interface PendingKey {
  accountId: string;
  importId: string;
}

export interface TransactionLinks {
  id: string;
  categoryId: string | null;
  recurringId: string | null;
  /** Makes it a transfer to or from this account. */
  transferAccountId?: string | null;
  /** Renames the payee. */
  payee?: string;
}

/** A table's columns, but for the conditions kept only until they're converted to a query. */
function withoutConditions<T extends { conditions: unknown }>(columns: T): Omit<T, 'conditions'> {
  const { conditions: _, ...rest } = columns;
  return rest;
}
const RULE_COLUMNS = withoutConditions(getTableColumns(schema.rules));
const RECURRING_COLUMNS = withoutConditions(getTableColumns(schema.recurringTransactions));

/** How many days apart the two sides of a transfer can be, as banks date them. */
const TRANSFER_MATCH_DAYS = 5;

const daysApart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

export interface LinkedAccount {
  id: string;
  externalId: string;
  bankLinkId: string;
  lastSyncedAt: string | null;
  provider: BankProviderId;
}

export interface PotAccountRow {
  id: string;
  potId: string;
  name: string;
  closed: boolean;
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
    note: row.note,
    tags: row.tags,
    categoryId: row.categoryId,
    source: row.source,
    recurringId: row.recurringId,
    splits: [],
    transferAccountId: row.transferAccountId,
    awaitingBank: row.awaitingBank,
    ...(row.pendingImportId === null ? {} : { pendingImportId: row.pendingImportId }),
  };
}

/** One key for a pending payment, from its account and the bank's id. */
const pendingKey = ({ accountId, importId }: PendingKey) => `${accountId} ${importId}`;

/**
 * On the books: everything but transactions typed in by hand that wait for the
 * bank's, which count towards nothing until they're paired or kept.
 */
const ON_BOOKS = eq(schema.transactions.awaitingBank, false);

const NEWEST_FIRST = [desc(schema.transactions.date), desc(schema.transactions.createdAt), desc(schema.transactions.id)];

/**
 * A page link. Newest first, it is the last row's position, so pages stay
 * stable while new transactions arrive. In any other order it is how many
 * rows came before.
 */
type Cursor = [string, string, string] | [number];

const encodeCursor = (parts: Cursor) => Buffer.from(JSON.stringify(parts)).toString('base64url');

function decodeCursor(cursor: string, keyed: boolean): Cursor {
  try {
    const parts = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown;
    if (keyed && Array.isArray(parts) && parts.length === 3 && parts.every((part) => typeof part === 'string')) {
      return parts as [string, string, string];
    }
    if (!keyed && Array.isArray(parts) && parts.length === 1 && Number.isSafeInteger(parts[0]) && (parts[0] as number) > 0) {
      return parts as [number];
    }
  } catch {
    // Fall through to the error below.
  }
  throw new BadRequestError('That page link is no longer valid');
}

/** Sorting by anything else keeps the newest first among equals, then a fixed order. */
const SORT_COLUMNS: Record<Exclude<TransactionSort, 'date'>, SQL | typeof schema.transactions.amount> = {
  amount: schema.transactions.amount,
  payee: sql`lower(${schema.transactions.payee})`,
  category: sql`lower(${schema.categories.name})`,
  account: sql`lower(${schema.accounts.name})`,
};

export interface TransactionOrder {
  sort?: TransactionSort;
  order?: SortOrder;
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
    const [group] = await this.db.update(schema.categoryGroups).set(changes).where(eq(schema.categoryGroups.id, groupId)).returning();
    if (!group) throw new NotFoundError('Category group', groupId);
    return group;
  }

  /** Deletes a group and its categories, moving their transactions and assigned money to `moveTo` if given. */
  async deleteGroup(groupId: string, moveTo?: string): Promise<void> {
    const categories = await this.db
      .select({ id: schema.categories.id })
      .from(schema.categories)
      .where(eq(schema.categories.groupId, groupId));
    if (moveTo && categories.some((category) => category.id === moveTo)) {
      throw new BadRequestError('Move the money to a category outside the group you’re deleting');
    }
    for (const category of categories) {
      await this.deleteCategory(category.id, moveTo);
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
    const [category] = await this.db.update(schema.categories).set(changes).where(eq(schema.categories.id, categoryId)).returning();
    if (!category) throw new NotFoundError('Category', categoryId);
    return category;
  }

  /**
   * Deletes a category. With `moveTo`, its transactions (split parts too),
   * rules, schedules and assigned money move to that category. Without, its
   * transactions become uncategorised, its rules go, and splits with a part in
   * it are undone.
   */
  async deleteCategory(categoryId: string, moveTo?: string): Promise<void> {
    if (moveTo !== undefined) {
      if (moveTo === categoryId) throw new BadRequestError('Choose another category to move the money to');
      await this.requireCategory(moveTo, false);
      await this.requireCategory(categoryId, false);
      await this.db.update(schema.transactions).set({ categoryId: moveTo }).where(eq(schema.transactions.categoryId, categoryId));
      await this.db.update(schema.transactionSplits).set({ categoryId: moveTo }).where(eq(schema.transactionSplits.categoryId, categoryId));
      await this.db.update(schema.rules).set({ categoryId: moveTo }).where(eq(schema.rules.categoryId, categoryId));
      await this.db
        .update(schema.recurringTransactions)
        .set({ categoryId: moveTo })
        .where(eq(schema.recurringTransactions.categoryId, categoryId));
      for (const assignment of await this.db.select().from(schema.assignments).where(eq(schema.assignments.categoryId, categoryId))) {
        await this.db
          .insert(schema.assignments)
          .values({ month: assignment.month, categoryId: moveTo, amount: assignment.amount })
          .onConflictDoUpdate({
            target: [schema.assignments.month, schema.assignments.categoryId],
            set: { amount: sql`${schema.assignments.amount} + ${assignment.amount}` },
          });
      }
    } else {
      // A split with a part in this category no longer adds up, so it's undone.
      const split = await this.db
        .selectDistinct({ id: schema.transactionSplits.transactionId })
        .from(schema.transactionSplits)
        .where(eq(schema.transactionSplits.categoryId, categoryId));
      for (const row of split) await this.undoSplit(row.id);
      await this.db.update(schema.transactions).set({ categoryId: null }).where(eq(schema.transactions.categoryId, categoryId));
      // A rule that also renames the payee keeps doing that.
      await this.db.delete(schema.rules).where(and(eq(schema.rules.categoryId, categoryId), isNull(schema.rules.payee)));
      await this.db.update(schema.rules).set({ categoryId: null, transferAccountId: null }).where(eq(schema.rules.categoryId, categoryId));
      await this.db
        .update(schema.recurringTransactions)
        .set({ categoryId: null })
        .where(eq(schema.recurringTransactions.categoryId, categoryId));
    }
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
  async setTarget(month: Month, categoryId: string, target: Omit<CategoryTarget, 'categoryId' | 'month'>): Promise<CategoryTarget> {
    await this.requireCategory(categoryId, false);
    const [saved] = await this.db
      .insert(schema.categoryTargets)
      .values({ ...target, categoryId, month })
      .onConflictDoUpdate({ target: [schema.categoryTargets.categoryId, schema.categoryTargets.month], set: target })
      .returning();
    return saved as CategoryTarget;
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

  /** Takes back everything assigned in a month, so it's all Ready to Assign again. */
  async clearAssignments(month: Month): Promise<void> {
    await this.db.delete(schema.assignments).where(eq(schema.assignments.month, month));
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

  /**
   * Moves assigned money from one category to another within a month.
   * INCOME_CATEGORY_ID stands for Ready to Assign, which is whatever isn't
   * assigned, so that side needs no change.
   */
  async moveMoney(month: Month, fromCategoryId: string, toCategoryId: string, amount: number): Promise<void> {
    const sides = (
      [
        [fromCategoryId, -amount],
        [toCategoryId, amount],
      ] as const
    ).filter(([categoryId]) => categoryId !== INCOME_CATEGORY_ID);
    for (const [categoryId] of sides) await this.requireCategory(categoryId, false);
    for (const [categoryId, change] of sides) await this.assign(month, categoryId, (await this.getAssigned(month, categoryId)) + change);
  }

  // Accounts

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

  private toAccount(row: AccountRow, link: BankLink | null, balance: number): Account {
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
      pot: row.potOf ? { accountId: row.potOf, potId: row.externalId as string } : null,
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
      await this.db.update(schema.accounts).set({ bankLinkId: input.bankLinkId, closed: false }).where(eq(schema.accounts.id, existing.id));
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
    // Its pots' accounts go with it, each like any other account.
    for (const pot of (await this.potAccounts(accountId)).values()) await this.deleteAccount(pot.id);
    // Transfers to the account lose their other side, so they need a category again.
    await this.db
      .update(schema.transactions)
      .set({ categoryId: null, transferAccountId: null, transferId: null })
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
   * Stops an account syncing with its bank. It stays, with its transactions,
   * as a manual account; linking the same bank account again picks it back up.
   */
  async unlinkAccount(accountId: string): Promise<Account> {
    const [account] = await this.db
      .select({ bankLinkId: schema.accounts.bankLinkId })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId));
    if (!account) throw new NotFoundError('Account', accountId);
    await this.db
      .update(schema.accounts)
      .set({ bankLinkId: null })
      .where(or(eq(schema.accounts.id, accountId), eq(schema.accounts.potOf, accountId)));
    // Without the bank, nothing would ever settle them.
    await this.replacePending(accountId, []);
    await this.dropUnusedLink(account.bankLinkId);
    return this.getAccount(accountId);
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
  private async dropUnusedLink(linkId: string | null): Promise<void> {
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
      .select({ id: schema.accounts.id, potId: schema.accounts.externalId, name: schema.accounts.name, closed: schema.accounts.closed })
      .from(schema.accounts)
      .where(eq(schema.accounts.potOf, accountId));
    return new Map(rows.map((row) => [row.potId as string, row as PotAccountRow]));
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

  /** Records a sync, and the balance the bank reported if it reported one. */
  /**
   * Replaces an account's pending payments with what the bank says is pending
   * now, categorised by rules and payee memory. One whose category you chose
   * keeps your choice.
   */
  async replacePending(accountId: string, pending: readonly ImportedTransaction[]): Promise<void> {
    const chosen = new Map((await this.listPending(accountId)).filter((row) => row.chosen).map((row) => [row.importId, row]));
    await this.db.delete(schema.pendingTransactions).where(eq(schema.pendingTransactions.accountId, accountId));
    // One typed in and paired with a payment that went without settling waits for the bank again.
    await this.db
      .update(schema.transactions)
      .set({ pendingImportId: null })
      .where(
        and(
          eq(schema.transactions.accountId, accountId),
          isNotNull(schema.transactions.pendingImportId),
          pending.length > 0
            ? notInArray(
                schema.transactions.pendingImportId,
                pending.map((payment) => payment.importId),
              )
            : undefined,
        ),
      );
    if (pending.length === 0) return;
    await this.db
      .insert(schema.pendingTransactions)
      .values(
        pending.map((payment) => {
          const mine = chosen.get(payment.importId);
          return {
            accountId,
            importId: payment.importId,
            date: payment.date,
            amount: payment.amount,
            payee: payment.payee,
            memo: payment.memo,
            categoryId: mine ? mine.categoryId : (payment.categoryId ?? null),
            transferAccountId: mine ? mine.transferAccountId : (payment.transferAccountId ?? null),
            chosen: Boolean(mine),
            recurringId: payment.recurringId ?? null,
          };
        }),
      )
      .onConflictDoNothing();
    await this.pairPendingByItself(accountId);
  }

  /**
   * Adds or updates one pending payment the bank told the app about. One whose
   * category you chose keeps it.
   */
  async savePending(accountId: string, payment: ImportedTransaction): Promise<void> {
    const where = and(eq(schema.pendingTransactions.accountId, accountId), eq(schema.pendingTransactions.importId, payment.importId));
    const [existing] = await this.db.select().from(schema.pendingTransactions).where(where);
    const values = {
      date: payment.date,
      amount: payment.amount,
      payee: payment.payee,
      memo: payment.memo,
      recurringId: payment.recurringId ?? null,
      ...(existing?.chosen ? {} : { categoryId: payment.categoryId ?? null, transferAccountId: payment.transferAccountId ?? null }),
    };
    await this.db
      .insert(schema.pendingTransactions)
      .values({ accountId, importId: payment.importId, chosen: false, categoryId: null, transferAccountId: null, ...values })
      .onConflictDoUpdate({ target: [schema.pendingTransactions.accountId, schema.pendingTransactions.importId], set: values });
    await this.pairPendingByItself(accountId);
  }

  /** Drops a pending payment once it has settled. */
  async removePending(accountId: string, importId: string): Promise<void> {
    await this.db
      .delete(schema.pendingTransactions)
      .where(and(eq(schema.pendingTransactions.accountId, accountId), eq(schema.pendingTransactions.importId, importId)));
  }

  /** Chooses a category for a pending payment, for the transaction to get when it settles. */
  async categorisePending(
    accountId: string,
    importId: string,
    { categoryId, transferAccountId }: { categoryId: string | null; transferAccountId: string | null },
  ): Promise<PendingTransaction> {
    const where = and(eq(schema.pendingTransactions.accountId, accountId), eq(schema.pendingTransactions.importId, importId));
    const [row] = await this.db.select().from(schema.pendingTransactions).where(where);
    if (!row) throw new NotFoundError('Pending payment', importId);
    if (categoryId === SPLIT_CATEGORY_ID) throw new BadRequestError('A payment can be split once it settles');
    await this.requireCategory(categoryId, true);
    if (transferAccountId) await this.requireTransferAccount(accountId, transferAccountId);
    // Paired with one typed in, which the payment becomes when it settles: that's what changes.
    const typed = (await this.pendingTaken()).get(pendingKey({ accountId, importId }));
    if (typed) {
      if (typed.categoryId === SPLIT_CATEGORY_ID) throw new BadRequestError('Change the split on the home page’s list, once it settles');
      if (transferAccountId) throw new BadRequestError('A payment typed in can’t be a transfer');
      await this.db.update(schema.transactions).set({ categoryId }).where(eq(schema.transactions.id, typed.id));
      return (await this.listPending(accountId)).find((payment) => payment.importId === importId) as PendingTransaction;
    }
    const [updated] = await this.db
      .update(schema.pendingTransactions)
      .set({ categoryId, transferAccountId, chosen: true })
      .where(where)
      .returning();
    return updated as PendingTransaction;
  }

  /**
   * The categories you chose for an account's pending payments, by the bank's id.
   * A category deleted since, or a transfer whose other account went, is left out.
   */
  async pendingChoices(accountId: string): Promise<Map<string, { categoryId: string; transferAccountId: string | null }>> {
    const categoryIds = new Set((await this.listCategories()).map((category) => category.id));
    const choices = new Map<string, { categoryId: string; transferAccountId: string | null }>();
    for (const row of await this.listPending(accountId)) {
      const { categoryId, transferAccountId } = row;
      // Rules choose again when it settles; only your own choice is carried over.
      if (!row.chosen || categoryId === null) continue;
      const known = categoryIds.has(categoryId) || (RESERVED_CATEGORY_IDS as readonly string[]).includes(categoryId);
      if (!known || (categoryId === TRANSFER_CATEGORY_ID && !transferAccountId)) continue;
      choices.set(row.importId, { categoryId, transferAccountId });
    }
    return choices;
  }

  /**
   * Pending payments, newest first, in one account or all of them. One paired
   * with a transaction typed in shows its payee and category.
   */
  async listPending(accountId?: string): Promise<PendingTransaction[]> {
    const [rows, taken] = await Promise.all([
      this.db
        .select()
        .from(schema.pendingTransactions)
        .where(accountId ? eq(schema.pendingTransactions.accountId, accountId) : undefined)
        .orderBy(desc(schema.pendingTransactions.date), asc(schema.pendingTransactions.importId)),
      this.pendingTaken(),
    ]);
    return rows.map((row) => {
      const typed = taken.get(pendingKey(row));
      return typed ? { ...row, payee: typed.payee, categoryId: typed.categoryId, transferAccountId: null, typedId: typed.id } : row;
    });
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

  // Transactions

  private transactionConditions(filter: TransactionFilter): SQL[] {
    const conditions: SQL[] = [ON_BOOKS];
    if (filter.accountId) conditions.push(eq(schema.transactions.accountId, filter.accountId));
    if (filter.month) conditions.push(like(schema.transactions.date, `${filter.month}-%`));
    if (filter.uncategorised) conditions.push(isNull(schema.transactions.categoryId));
    if (filter.recurringId) conditions.push(eq(schema.transactions.recurringId, filter.recurringId));
    if (filter.tag) conditions.push(arrayContains(schema.transactions.tags, [filter.tag]));
    if (filter.potId) conditions.push(eq(schema.transactions.potId, filter.potId));
    // One parameter however many there are; ids never have commas.
    if (filter.ids) conditions.push(sql`${schema.transactions.id} = any(string_to_array(${filter.ids.join(',')}, ','))`);
    if (filter.categoryId) {
      const parts = this.db
        .select({ id: schema.transactionSplits.transactionId })
        .from(schema.transactionSplits)
        .where(eq(schema.transactionSplits.categoryId, filter.categoryId));
      conditions.push(or(eq(schema.transactions.categoryId, filter.categoryId), inArray(schema.transactions.id, parts)) as SQL);
    }
    return conditions;
  }

  /** Every tag in use, alphabetically, with how many transactions have it. */
  /** Everything in the app, for moving it to another copy. */
  exportAll(now: Date): Promise<ExportFile> {
    return exportData(this.db, now);
  }

  /** Replaces everything in the app with an export. */
  importAll(file: ExportFile): Promise<ImportSummary> {
    return importData(this.db, file);
  }

  async listTags(): Promise<TagCount[]> {
    const tag = sql<string>`unnest(${schema.transactions.tags})`.as('tag');
    const tagged = this.db.select({ tag }).from(schema.transactions).as('tagged');
    const rows = await this.db
      .select({ tag: tagged.tag, count: sql<number>`count(*)::int` })
      .from(tagged)
      .groupBy(tagged.tag)
      .orderBy(asc(tagged.tag));
    return rows;
  }

  /** Every transaction a search could look at, with its splits. */
  async searchable(filter: TransactionFilter): Promise<Transaction[]> {
    return this.withSplits(await this.listTransactions(filter));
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
   * One page of transactions, newest first unless another order is given.
   * Each has the balance of its account once it is counted.
   */
  async pageTransactions(
    filter: TransactionFilter,
    limit: number,
    cursor?: string,
    { sort = 'date', order = 'desc' }: TransactionOrder = {},
  ): Promise<TransactionPage> {
    const conditions = this.transactionConditions(filter);
    // Newest first, a page carries on from the last row; any other way, from a count of rows.
    const keyed = sort === 'date' && order === 'desc';
    const position = cursor ? decodeCursor(cursor, keyed) : null;
    if (position?.length === 3) {
      const [date, createdAt, rowId] = position;
      conditions.push(
        sql`(${schema.transactions.date}, ${schema.transactions.createdAt}, ${schema.transactions.id}) < (${date}, ${createdAt}::timestamptz, ${rowId})`,
      );
    }
    const direction = order === 'asc' ? asc : desc;
    const ordering =
      sort === 'date'
        ? [direction(schema.transactions.date), direction(schema.transactions.createdAt), direction(schema.transactions.id)]
        : [sql`${direction(SORT_COLUMNS[sort])} nulls last`, ...NEWEST_FIRST];
    const offset = position?.length === 1 ? position[0] : 0;
    const rows = await this.db
      .select(getTableColumns(schema.transactions))
      .from(schema.transactions)
      .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
      .leftJoin(schema.categories, eq(schema.transactions.categoryId, schema.categories.id))
      .where(and(...conditions))
      .orderBy(...ordering)
      .limit(limit + 1)
      .offset(offset);
    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    let nextCursor: string | null = null;
    if (rows.length > limit && last) {
      nextCursor = encodeCursor(keyed ? [last.date, last.createdAt, last.id] : [offset + limit]);
    }
    const balances = await this.runningBalances(items.map((row) => row.id));
    return {
      items: (await this.withSplits(items.map(toTransaction))).map((transaction) => ({
        ...transaction,
        balance: balances.get(transaction.id) as number,
      })),
      nextCursor,
    };
  }

  /** Each transaction's account balance once it, and everything in that account before it, is counted. */
  private async runningBalances(transactionIds: string[]): Promise<Map<string, number>> {
    if (transactionIds.length === 0) return new Map();
    const before = sql`(select coalesce(sum(earlier.amount), 0) from ${schema.transactions} earlier
      where earlier.account_id = ${schema.transactions.accountId} and not earlier.awaiting_bank
      and (earlier.date, earlier.created_at, earlier.id) <= (${schema.transactions.date}, ${schema.transactions.createdAt}, ${schema.transactions.id}))`;
    const rows = await this.db
      .select({ id: schema.transactions.id, balance: sql<string>`${before}` })
      .from(schema.transactions)
      .where(inArray(schema.transactions.id, transactionIds));
    return new Map(rows.map((row) => [row.id, Number(row.balance)]));
  }

  /**
   * Money spent in each category from one month to another, in accounts on
   * the budget. Transfers and income aren't spending. Without a category,
   * only money going out counts, since money coming in is usually income.
   */
  async spendingReport(from: Month, to: Month): Promise<SpendingReport> {
    const months = monthRange(from, to);
    const month = sql<string>`substr(${schema.transactions.date}, 1, 7)`;
    const inRange = and(
      eq(schema.accounts.onBudget, true),
      ON_BOOKS,
      gte(schema.transactions.date, `${from}-01`),
      lte(schema.transactions.date, `${to}-31`),
    );
    const notSpending = [INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, SPLIT_CATEGORY_ID];
    const [whole, parts, uncategorised] = await Promise.all([
      this.db
        .select({ month, categoryId: schema.transactions.categoryId, amount: sql<string>`sum(${schema.transactions.amount})` })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(inRange, isNotNull(schema.transactions.categoryId), notInArray(schema.transactions.categoryId, notSpending)))
        .groupBy(month, schema.transactions.categoryId),
      this.db
        .select({ month, categoryId: schema.transactionSplits.categoryId, amount: sql<string>`sum(${schema.transactionSplits.amount})` })
        .from(schema.transactionSplits)
        .innerJoin(schema.transactions, eq(schema.transactionSplits.transactionId, schema.transactions.id))
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(inRange, notInArray(schema.transactionSplits.categoryId, notSpending)))
        .groupBy(month, schema.transactionSplits.categoryId),
      this.db
        .select({ month, categoryId: sql<null>`null`, amount: sql<string>`sum(${schema.transactions.amount})` })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(and(inRange, isNull(schema.transactions.categoryId), lt(schema.transactions.amount, 0)))
        .groupBy(month),
    ]);
    const byCategory = new Map<string | null, number[]>();
    for (const row of [...whole, ...parts, ...uncategorised]) {
      const amounts = byCategory.get(row.categoryId) ?? months.map(() => 0);
      const at = months.indexOf(row.month);
      amounts[at] = (amounts[at] as number) - Number(row.amount);
      byCategory.set(row.categoryId, amounts);
    }
    return {
      months,
      rows: [...byCategory].map(([categoryId, amounts]) => ({
        categoryId,
        amounts,
        total: amounts.reduce((total, amount) => total + amount, 0),
      })),
    };
  }

  async createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    const { transferAccountId, ...fields } = input;
    await this.getAccount(fields.accountId);
    await this.requireCategory(fields.categoryId, true);
    const [row] = (await this.db
      .insert(schema.transactions)
      .values({ id: id(), ...fields, source: 'manual' })
      .returning()) as [TransactionRow];
    if (!transferAccountId) return toTransaction(row);
    await this.makeTransfer(row.id, transferAccountId);
    return this.getTransaction(row.id);
  }

  async getTransaction(transactionId: string): Promise<Transaction> {
    return (await this.withSplits([toTransaction(await this.transactionRow(transactionId))]))[0] as Transaction;
  }

  private async transactionRow(transactionId: string): Promise<TransactionRow> {
    const [row] = await this.db.select().from(schema.transactions).where(eq(schema.transactions.id, transactionId));
    if (!row) throw new NotFoundError('Transaction', transactionId);
    return row;
  }

  /**
   * Makes a transaction a transfer to or from another account. The money's
   * other side is a transaction there: one already imported from the bank if
   * there is one for the opposite amount within a few days, otherwise a new one.
   */
  async makeTransfer(transactionId: string, toAccountId: string): Promise<void> {
    const row = await this.transactionRow(transactionId);
    if (row.transferId !== null && row.transferAccountId === toAccountId) return;
    await this.requireTransferAccount(row.accountId, toAccountId);
    await this.breakTransfer(row);
    if (row.categoryId === SPLIT_CATEGORY_ID) await this.breakSplitTransfers(transactionId);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    const otherId = await this.otherSide(row, row.amount, row.payee, toAccountId);
    await this.db
      .update(schema.transactions)
      .set({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: toAccountId, transferId: otherId })
      .where(eq(schema.transactions.id, transactionId));
  }

  /** Checks the other account of a transfer exists and isn't the one the money is already in. */
  private async requireTransferAccount(fromAccountId: string, toAccountId: string): Promise<void> {
    if (toAccountId === fromAccountId) throw new BadRequestError('A transfer needs two different accounts');
    await this.getAccount(toAccountId);
  }

  /**
   * The other side of money moving from `row`'s account to another: a
   * transaction already imported there for the opposite amount within a few
   * days if there is one, otherwise a new one. Either way it points back at `row`.
   */
  private async otherSide(row: TransactionRow, amount: number, payee: string, toAccountId: string): Promise<string> {
    const candidates = await this.db
      .select()
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.accountId, toAccountId),
          ON_BOOKS,
          eq(schema.transactions.amount, -amount),
          isNull(schema.transactions.transferId),
          sql`(${schema.transactions.categoryId} is null or ${schema.transactions.categoryId} = ${TRANSFER_CATEGORY_ID})`,
          gte(schema.transactions.date, addDays(row.date, -TRANSFER_MATCH_DAYS)),
          sql`${schema.transactions.date} <= ${addDays(row.date, TRANSFER_MATCH_DAYS)}`,
        ),
      );
    const [match] = candidates.sort((a, b) => daysApart(a.date, row.date) - daysApart(b.date, row.date));
    if (match) {
      await this.db
        .update(schema.transactions)
        .set({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: row.accountId, transferId: row.id })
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
      categoryId: TRANSFER_CATEGORY_ID,
      source: 'manual',
      transferAccountId: row.accountId,
      transferId: row.id,
      madeForTransfer: true,
    });
    return otherId;
  }

  /** Takes away the other side of a transfer: deleted if this app made it up, otherwise left needing a category. */
  private async dropSide(sideId: string): Promise<void> {
    const [side] = (await this.db.select().from(schema.transactions).where(eq(schema.transactions.id, sideId))) as [TransactionRow];
    if (side.madeForTransfer) {
      await this.db.delete(schema.transactions).where(eq(schema.transactions.id, side.id));
    } else {
      await this.db
        .update(schema.transactions)
        .set({ categoryId: null, transferAccountId: null, transferId: null })
        .where(eq(schema.transactions.id, side.id));
    }
  }

  /**
   * Stops a transaction being a transfer. A side this app made up is deleted;
   * one from the bank stays, needing a category again. When the other side is
   * a split transaction with a part moving money here, that split is undone.
   */
  private async breakTransfer(row: TransactionRow): Promise<void> {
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
  private async breakSplitTransfers(transactionId: string, keep?: string): Promise<void> {
    const parts = await this.db
      .select({ transferId: schema.transactionSplits.transferId })
      .from(schema.transactionSplits)
      .where(and(eq(schema.transactionSplits.transactionId, transactionId), isNotNull(schema.transactionSplits.transferId)));
    for (const { transferId } of parts) {
      if (transferId !== keep) await this.dropSide(transferId as string);
    }
  }

  /** Undoes a split, leaving the transaction uncategorised. `keep` is a transfer side that stays. */
  private async undoSplit(transactionId: string, keep?: string): Promise<void> {
    await this.breakSplitTransfers(transactionId, keep);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    await this.db.update(schema.transactions).set({ categoryId: null }).where(eq(schema.transactions.id, transactionId));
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
        .map(({ categoryId, amount, payee, transferAccountId }) => ({ categoryId, amount, payee, transferAccountId })),
    }));
  }

  /**
   * Splits a transaction across categories. The parts must add up to its
   * amount. A part can be a transfer to another account, which then gets the
   * money's other side. An empty list undoes a split, leaving it uncategorised.
   */
  async splitTransaction(transactionId: string, splits: readonly Split[]): Promise<Transaction> {
    const existing = await this.transactionRow(transactionId);
    if (splits.length > 0 && splits.reduce((total, split) => total + split.amount, 0) !== existing.amount) {
      throw new BadRequestError('The parts of a split must add up to the transaction’s amount');
    }
    for (const split of splits) {
      await this.requireCategory(split.categoryId, true);
      if (split.categoryId === TRANSFER_CATEGORY_ID)
        await this.requireTransferAccount(existing.accountId, split.transferAccountId as string);
    }
    await this.breakTransfer(existing);
    await this.breakSplitTransfers(transactionId);
    await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    for (const [index, split] of splits.entries()) {
      const transferAccountId = split.categoryId === TRANSFER_CATEGORY_ID ? split.transferAccountId : null;
      const transferId = transferAccountId
        ? await this.otherSide(existing, split.amount, split.payee || existing.payee, transferAccountId)
        : null;
      await this.db
        .insert(schema.transactionSplits)
        .values({ id: id(), transactionId, ...split, transferAccountId, transferId, sortOrder: index });
    }
    const [row] = (await this.db
      .update(schema.transactions)
      .set({ categoryId: splits.length > 0 ? SPLIT_CATEGORY_ID : null })
      .where(eq(schema.transactions.id, transactionId))
      .returning()) as [TransactionRow];
    return (await this.withSplits([toTransaction(row)]))[0] as Transaction;
  }

  async updateTransaction(transactionId: string, changes: UpdateTransactionInput): Promise<Transaction> {
    const { transferAccountId, ...fields } = changes;
    await this.requireCategory(fields.categoryId, true);
    const current = await this.transactionRow(transactionId);
    if (fields.categoryId === TRANSFER_CATEGORY_ID && !transferAccountId && current.transferAccountId === null) {
      throw new BadRequestError(TRANSFER_NEEDS_ACCOUNT);
    }
    if (fields.amount !== undefined && fields.categoryId === undefined && transferAccountId === undefined) {
      if (current.categoryId === SPLIT_CATEGORY_ID && current.amount !== fields.amount) {
        throw new BadRequestError('Undo the split before changing the amount, so the parts still add up.');
      }
    }
    // Giving a split transaction one category undoes the split.
    if (fields.categoryId !== undefined || transferAccountId !== undefined) {
      await this.breakSplitTransfers(transactionId);
      await this.db.delete(schema.transactionSplits).where(eq(schema.transactionSplits.transactionId, transactionId));
    } else if (current.categoryId === SPLIT_CATEGORY_ID && fields.date !== undefined) {
      // The other sides this app made for the split's transfer parts follow its date.
      await this.db
        .update(schema.transactions)
        .set({ date: fields.date })
        .where(and(eq(schema.transactions.transferId, transactionId), eq(schema.transactions.madeForTransfer, true)));
    }
    const stopsTransfer = transferAccountId === null || (fields.categoryId !== undefined && fields.categoryId !== TRANSFER_CATEGORY_ID);
    if (stopsTransfer) await this.breakTransfer(current);
    if (Object.keys(fields).length > 0) {
      await this.db.update(schema.transactions).set(fields).where(eq(schema.transactions.id, transactionId));
    }
    if (transferAccountId) {
      await this.makeTransfer(transactionId, transferAccountId);
    } else if (!stopsTransfer && current.transferId !== null && (fields.amount !== undefined || fields.date !== undefined)) {
      // A side this app made follows the one it was made for.
      await this.db
        .update(schema.transactions)
        .set({ amount: -(fields.amount ?? current.amount), date: fields.date ?? current.date })
        .where(and(eq(schema.transactions.id, current.transferId), eq(schema.transactions.madeForTransfer, true)));
    }
    return this.getTransaction(transactionId);
  }

  /** Deletes a transaction. One from the bank is remembered, so syncing doesn't bring it back. */
  async deleteTransaction(transactionId: string): Promise<void> {
    const row = await this.transactionRow(transactionId);
    await this.breakTransfer(row);
    if (row.categoryId === SPLIT_CATEGORY_ID) await this.breakSplitTransfers(transactionId);
    // The starting balance is the app's own, made again whenever it's needed.
    if (row.importId !== null && row.importId !== STARTING_BALANCE_ID) {
      await this.db.insert(schema.deletedImports).values({ accountId: row.accountId, importId: row.importId }).onConflictDoNothing();
    }
    await this.db.delete(schema.transactions).where(eq(schema.transactions.id, transactionId));
  }

  /**
   * Adds a transaction typed in by hand. In an account the bank sends
   * transactions for, it waits for the bank's to pair with, and pairs at once
   * with one already here that is surely it.
   */
  async addByHand(input: HandEntryInput): Promise<Transaction> {
    const { splits, ...fields } = input;
    const account = await this.getAccount(fields.accountId);
    const created = await this.createTransaction({
      ...fields,
      categoryId: splits.length > 0 ? null : fields.categoryId,
      memo: '',
      tags: [],
      transferAccountId: null,
    });
    if (splits.length > 0)
      await this.splitTransaction(
        created.id,
        splits.map((split) => ({ ...split, transferAccountId: null })),
      );
    if (account.bank === null) return this.getTransaction(created.id);
    await this.db.update(schema.transactions).set({ awaitingBank: true }).where(eq(schema.transactions.id, created.id));
    const typed = { ...fields, split: splits.length > 0 };
    // Only ones dated the same day or later: an earlier one is more likely a payment before this one.
    const [match] = (await this.pairable(created.id, fields.date, addDays(fields.date, PAIR_PICK_DAYS)))
      .filter((bank) => bank.accountId === fields.accountId && canPairByItself(typed, bank))
      .sort((a, b) => pairDistance(typed, a) - pairDistance(typed, b));
    if (match) return this.pair(created.id, match.id);
    await this.pairPendingByItself(fields.accountId);
    return this.getTransaction(created.id);
  }

  /** Pairs transactions typed in and waiting with the account's pending payments that are surely them. */
  private async pairPendingByItself(accountId: string): Promise<void> {
    const waiting = (
      await this.db
        .select()
        .from(schema.transactions)
        .where(
          and(
            eq(schema.transactions.accountId, accountId),
            eq(schema.transactions.awaitingBank, true),
            isNull(schema.transactions.pendingImportId),
          ),
        )
    ).map((row) => ({ ...row, split: row.categoryId === SPLIT_CATEGORY_ID }));
    if (waiting.length === 0) return;
    const taken = await this.pendingTaken();
    const free = (await this.listPending(accountId)).filter((payment) => !taken.has(pendingKey(payment)));
    for (const payment of free) {
      const [typed] = waiting
        .filter((candidate) => canPairByItself(candidate, payment))
        .sort((a, b) => pairDistance(a, payment) - pairDistance(b, payment));
      if (!typed) continue;
      waiting.splice(waiting.indexOf(typed), 1);
      await this.db.update(schema.transactions).set({ pendingImportId: payment.importId }).where(eq(schema.transactions.id, typed.id));
    }
  }

  /**
   * Transactions typed in by hand that are waiting for the bank's, newest
   * first. Ones paired with a pending payment wait for it to settle instead.
   */
  async awaitingBank(): Promise<Transaction[]> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.awaitingBank, true), isNull(schema.transactions.pendingImportId)))
      .orderBy(...NEWEST_FIRST);
    return this.withSplits(rows.map(toTransaction));
  }

  /** The bank's transactions not yet paired with one typed in, from `from` to `to`, going the same way as `typedId`. */
  private async pairable(typedId: string, from: IsoDate, to: IsoDate): Promise<TransactionRow[]> {
    const typed = await this.transactionRow(typedId);
    return this.db
      .select()
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.source, 'bank'),
          eq(schema.transactions.paired, false),
          isNull(schema.transactions.transferId),
          sql`${schema.transactions.importId} is distinct from ${STARTING_BALANCE_ID}`,
          sql`${schema.transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`,
          typed.amount < 0 ? lt(schema.transactions.amount, 0) : gte(schema.transactions.amount, 0),
          gte(schema.transactions.date, from),
          lte(schema.transactions.date, to),
        ),
      );
  }

  /** The bank's transactions that a transaction typed in could be, likeliest first. */
  async pairOptions(typedId: string): Promise<Transaction[]> {
    const typed = await this.awaitingRow(typedId);
    const options = await this.pairable(typedId, addDays(typed.date, -PAIR_PICK_DAYS), addDays(typed.date, PAIR_PICK_DAYS));
    return options
      .sort(
        (a, b) =>
          Number(b.accountId === typed.accountId) - Number(a.accountId === typed.accountId) ||
          pairDistance(typed, a) - pairDistance(typed, b),
      )
      .slice(0, 20)
      .map(toTransaction);
  }

  /** The bank's pending payments a transaction typed in could be, likeliest first. */
  async pendingPairOptions(typedId: string): Promise<PendingTransaction[]> {
    const typed = await this.awaitingRow(typedId);
    const taken = await this.pendingTaken();
    return (await this.listPending())
      .filter((payment) => payment.amount < 0 === typed.amount < 0 && !taken.has(pendingKey(payment)))
      .sort(
        (a, b) =>
          Number(b.accountId === typed.accountId) - Number(a.accountId === typed.accountId) ||
          pairDistance(typed, a) - pairDistance(typed, b),
      )
      .slice(0, 20);
  }

  /** Pending payments already paired with a transaction typed in, by `pendingKey`. */
  private async pendingTaken(): Promise<Map<string, TransactionRow>> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.awaitingBank, true), isNotNull(schema.transactions.pendingImportId)));
    return new Map(rows.map((row) => [pendingKey({ accountId: row.accountId, importId: row.pendingImportId as string }), row]));
  }

  /**
   * Pairs a transaction typed in with a payment the bank hasn't settled yet.
   * It stays off the books, as the payment does, and becomes the bank's
   * transaction when the payment settles, keeping what was typed in. Until
   * then the payment shows the payee and category typed in.
   */
  async pairWithPending(typedId: string, { accountId, importId }: PendingKey): Promise<Transaction> {
    const typed = await this.awaitingRow(typedId);
    const [payment] = (await this.listPending(accountId)).filter((row) => row.importId === importId);
    if (!payment) throw new NotFoundError('Pending payment', importId);
    if (payment.amount < 0 !== typed.amount < 0) throw new BadRequestError('That payment goes the other way');
    const holder = (await this.pendingTaken()).get(pendingKey(payment));
    if (holder && holder.id !== typedId) throw new BadRequestError('That pending payment is already paired');
    if (typed.categoryId === SPLIT_CATEGORY_ID && payment.amount !== typed.amount) {
      throw new BadRequestError('A split can pair with the bank’s payment once the amounts match, or once it settles');
    }
    await this.db
      .update(schema.transactions)
      .set({ accountId: payment.accountId, pendingImportId: payment.importId })
      .where(eq(schema.transactions.id, typedId));
    return this.getTransaction(typedId);
  }

  private async awaitingRow(typedId: string): Promise<TransactionRow> {
    const typed = await this.transactionRow(typedId);
    if (!typed.awaitingBank) throw new BadRequestError('That transaction isn’t waiting for the bank’s');
    return typed;
  }

  /**
   * Pairs a transaction typed in with the bank's, which it then stands in for:
   * the bank's amount, date, account and id, with the payee, category, split
   * and note typed in. A split whose parts no longer add up needs new `splits`.
   */
  async pair(typedId: string, bankId: string, splits?: HandEntryInput['splits']): Promise<Transaction> {
    const typed = await this.awaitingRow(typedId);
    const [bank] = await this.pairable(typedId, '0000-01-01', '9999-12-31').then((rows) => rows.filter((row) => row.id === bankId));
    if (!bank) throw new BadRequestError('That bank transaction can’t be paired: it may be paired already, or go the other way');
    const parts = splits ?? (await this.getTransaction(typedId)).splits;
    if (typed.categoryId === SPLIT_CATEGORY_ID && parts.reduce((total, part) => total + part.amount, 0) !== bank.amount) {
      throw new BadRequestError('Change the parts of the split so they add up to the bank’s amount');
    }
    // Removed outright, not remembered as deleted: its id lives on in the one typed in.
    await this.db.delete(schema.transactions).where(eq(schema.transactions.id, bank.id));
    await this.db
      .update(schema.transactions)
      .set({
        accountId: bank.accountId,
        date: bank.date,
        amount: bank.amount,
        importId: bank.importId,
        source: 'bank',
        memo: typed.memo || bank.memo,
        note: typed.note || bank.note,
        tags: [...new Set([...typed.tags, ...bank.tags])],
        recurringId: typed.recurringId ?? bank.recurringId,
        potId: bank.potId,
        awaitingBank: false,
        pendingImportId: null,
        paired: true,
      })
      .where(eq(schema.transactions.id, typedId));
    if (typed.categoryId === SPLIT_CATEGORY_ID) {
      await this.splitTransaction(
        typedId,
        parts.map((part) => ({ ...part, transferAccountId: null })),
      );
    }
    return this.getTransaction(typedId);
  }

  /** Stops a transaction typed in waiting for the bank's, such as cash the bank will never see. */
  async keepWithoutBank(typedId: string): Promise<Transaction> {
    await this.awaitingRow(typedId);
    await this.db
      .update(schema.transactions)
      .set({ awaitingBank: false, pendingImportId: null })
      .where(eq(schema.transactions.id, typedId));
    return this.getTransaction(typedId);
  }

  /**
   * When the bank sends a transaction that is surely one typed in and waiting,
   * the one typed in becomes the bank's, keeping its payee, category and
   * split. Returns the rest.
   */
  private async claimTypedIn(accountId: string, imported: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    const waiting = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.awaitingBank, true)));
    if (waiting.length === 0 || imported.length === 0) return [...imported];
    const known = new Set(
      (
        await this.db
          .select({ importId: schema.transactions.importId })
          .from(schema.transactions)
          .where(
            and(
              eq(schema.transactions.accountId, accountId),
              inArray(
                schema.transactions.importId,
                imported.map((t) => t.importId),
              ),
            ),
          )
      ).map((row) => row.importId),
    );
    const rest: ImportedTransaction[] = [];
    // One paired with the payment while it was pending is surely it, unless a split no longer adds up.
    const settled = (candidate: TransactionRow, transaction: ImportedTransaction) =>
      candidate.pendingImportId === transaction.importId &&
      (candidate.categoryId !== SPLIT_CATEGORY_ID || candidate.amount === transaction.amount);
    for (const transaction of imported) {
      const typed = known.has(transaction.importId)
        ? undefined
        : (waiting.find((candidate) => settled(candidate, transaction)) ??
          waiting
            .filter((candidate) => canPairByItself({ ...candidate, split: candidate.categoryId === SPLIT_CATEGORY_ID }, transaction))
            .sort((a, b) => pairDistance(a, transaction) - pairDistance(b, transaction))[0]);
      if (!typed) {
        rest.push(transaction);
        continue;
      }
      waiting.splice(waiting.indexOf(typed), 1);
      await this.db
        .update(schema.transactions)
        .set({
          source: 'bank',
          importId: transaction.importId,
          date: transaction.date,
          amount: transaction.amount,
          memo: typed.memo || transaction.memo,
          recurringId: typed.recurringId ?? transaction.recurringId ?? null,
          potId: transaction.potId ?? null,
          awaitingBank: false,
          pendingImportId: null,
          paired: true,
        })
        .where(eq(schema.transactions.id, typed.id));
    }
    return rest;
  }

  /** The category most recently used for each payee, for auto-categorising imports. */
  async payeeCategories(): Promise<Map<string, string>> {
    const rows = await this.db
      .select({ payee: schema.transactions.payee, categoryId: schema.transactions.categoryId })
      .from(schema.transactions)
      .where(
        // A transfer needs its other account, which a payee's last category doesn't say.
        sql`${schema.transactions.categoryId} is not null and ${schema.transactions.categoryId} not in (${SPLIT_CATEGORY_ID}, ${TRANSFER_CATEGORY_ID}) and ${schema.transactions.payee} <> ''`,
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
    const deleted = new Set(
      (
        await this.db
          .select({ importId: schema.deletedImports.importId })
          .from(schema.deletedImports)
          .where(eq(schema.deletedImports.accountId, accountId))
      ).map((row) => row.importId),
    );
    const fresh = await this.claimTypedIn(
      accountId,
      await this.claimTransferSides(
        accountId,
        imported.filter((transaction) => !deleted.has(transaction.importId)),
      ),
    );
    const added: string[] = [];
    for (let start = 0; start < fresh.length; start += IMPORT_BATCH) {
      const inserted = await this.db
        .insert(schema.transactions)
        .values(
          fresh.slice(start, start + IMPORT_BATCH).map(({ transferAccountId: _, ...transaction }) => ({
            id: id(),
            accountId,
            source: 'bank' as const,
            ...transaction,
            categoryId: transaction.categoryId ?? null,
            recurringId: transaction.recurringId ?? null,
          })),
        )
        .onConflictDoNothing({ target: [schema.transactions.accountId, schema.transactions.importId] })
        .returning({ id: schema.transactions.id, importId: schema.transactions.importId });
      added.push(...inserted.map((row) => row.importId as string));
      const transfers = new Map(fresh.filter((t) => t.transferAccountId).map((t) => [t.importId, t.transferAccountId as string]));
      for (const row of inserted) {
        const to = transfers.get(row.importId as string);
        if (to) await this.makeTransfer(row.id, to);
      }
    }
    return added;
  }

  /**
   * When the bank sends a transaction that is the other side of a transfer
   * this app already made up (cash taken out, say, before the cash account's
   * bank caught up), the made-up side becomes the bank's. Returns the rest.
   */
  private async claimTransferSides(accountId: string, imported: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    const waiting = await this.db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.madeForTransfer, true)));
    if (waiting.length === 0) return [...imported];
    const known = new Set(
      (
        await this.db
          .select({ importId: schema.transactions.importId })
          .from(schema.transactions)
          .where(
            and(
              eq(schema.transactions.accountId, accountId),
              inArray(
                schema.transactions.importId,
                imported.map((t) => t.importId),
              ),
            ),
          )
      ).map((row) => row.importId),
    );
    const rest: ImportedTransaction[] = [];
    for (const transaction of imported) {
      const side = known.has(transaction.importId)
        ? undefined
        : waiting
            .filter(
              (candidate) => candidate.amount === transaction.amount && daysApart(candidate.date, transaction.date) <= TRANSFER_MATCH_DAYS,
            )
            .sort((a, b) => daysApart(a.date, transaction.date) - daysApart(b.date, transaction.date))[0];
      if (!side) {
        rest.push(transaction);
        continue;
      }
      waiting.splice(waiting.indexOf(side), 1);
      await this.db
        .update(schema.transactions)
        .set({ source: 'bank', madeForTransfer: false, importId: transaction.importId, date: transaction.date, payee: transaction.payee })
        .where(eq(schema.transactions.id, side.id));
    }
    return rest;
  }

  /** Saves new categories and recurring links worked out by the rules. */
  async saveLinks(links: readonly TransactionLinks[]): Promise<void> {
    for (const { id: transactionId, categoryId, recurringId, transferAccountId, payee } of links) {
      await this.db
        .update(schema.transactions)
        .set({ categoryId, recurringId, ...(payee === undefined ? {} : { payee }) })
        .where(eq(schema.transactions.id, transactionId));
      if (transferAccountId) await this.makeTransfer(transactionId, transferAccountId);
    }
  }

  /** Fills in what rules chose for pending payments, leaving the ones you chose yourself. */
  async savePendingLinks(links: readonly (PendingKey & Omit<TransactionLinks, 'id'>)[]): Promise<void> {
    for (const { accountId, importId, categoryId, recurringId, transferAccountId } of links) {
      await this.db
        .update(schema.pendingTransactions)
        .set({ categoryId, recurringId, transferAccountId })
        .where(
          and(
            eq(schema.pendingTransactions.accountId, accountId),
            eq(schema.pendingTransactions.importId, importId),
            eq(schema.pendingTransactions.chosen, false),
          ),
        );
    }
  }

  async unlinkRecurring(recurringId: string): Promise<void> {
    await this.db.update(schema.transactions).set({ recurringId: null }).where(eq(schema.transactions.recurringId, recurringId));
  }

  /** Every transaction linked to a recurring transaction, newest first. */
  async recurringMatches(): Promise<Transaction[]> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(isNotNull(schema.transactions.recurringId), ON_BOOKS))
      .orderBy(desc(schema.transactions.date), desc(schema.transactions.createdAt));
    return rows.map(toTransaction);
  }

  // Rules

  async listRules(): Promise<Rule[]> {
    return this.db.select(RULE_COLUMNS).from(schema.rules).orderBy(asc(schema.rules.sortOrder), asc(schema.rules.id));
  }

  /** Checks a rule's transfer account, which only a transfer rule keeps. */
  private async ruleTransfer(categoryId: string | null, transferAccountId: string | null | undefined): Promise<string | null> {
    if (categoryId !== TRANSFER_CATEGORY_ID) return null;
    if (!transferAccountId) throw new BadRequestError(TRANSFER_NEEDS_ACCOUNT);
    await this.getAccount(transferAccountId);
    return transferAccountId;
  }

  async createRule(input: RuleInput): Promise<Rule> {
    await this.requireCategory(input.categoryId, true);
    input = { ...input, transferAccountId: await this.ruleTransfer(input.categoryId, input.transferAccountId) };
    const [{ next }] = (await this.db
      .select({ next: sql<number>`coalesce(max(${schema.rules.sortOrder}), 0) + 1` })
      .from(schema.rules)) as [{ next: number }];
    const [rule] = (await this.db
      .insert(schema.rules)
      .values({ id: id(), ...input, sortOrder: Number(next) })
      .returning(RULE_COLUMNS)) as [Rule];
    return rule;
  }

  async updateRule(ruleId: string, changes: UpdateRuleInput): Promise<Rule> {
    await this.requireCategory(changes.categoryId, true);
    if (changes.categoryId !== undefined || changes.transferAccountId !== undefined) {
      const [current] = await this.db.select().from(schema.rules).where(eq(schema.rules.id, ruleId));
      if (!current) throw new NotFoundError('Rule', ruleId);
      changes = {
        ...changes,
        transferAccountId: await this.ruleTransfer(
          changes.categoryId ?? current.categoryId,
          changes.transferAccountId !== undefined ? changes.transferAccountId : current.transferAccountId,
        ),
      };
    }
    const [current] = await this.db.select().from(schema.rules).where(eq(schema.rules.id, ruleId));
    if (!current) throw new NotFoundError('Rule', ruleId);
    const next = { ...current, ...changes };
    if (next.categoryId === null && next.payee === null) throw new BadRequestError(RULE_DOES_NOTHING);
    const [rule] = (await this.db.update(schema.rules).set(changes).where(eq(schema.rules.id, ruleId)).returning(RULE_COLUMNS)) as [Rule];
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

  /** How many on-budget transactions this month, and pending payments, have no category yet. */
  async uncategorisedCounts(month: Month): Promise<{ uncategorised: number; uncategorisedPending: number }> {
    const { transactions, pending } = await this.uncategorised(month);
    return { uncategorised: transactions.length, uncategorisedPending: pending.length };
  }

  /**
   * On-budget transactions in the month with no category, and pending card
   * payments with none: the transaction ids, and each pending one's account
   * and the bank's id for it.
   */
  async uncategorised(month: Month): Promise<{ transactions: string[]; pending: string[] }> {
    const [transactions, pending] = await Promise.all([
      this.db
        .select({ id: schema.transactions.id })
        .from(schema.transactions)
        .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
        .where(
          and(
            eq(schema.accounts.onBudget, true),
            ON_BOOKS,
            isNull(schema.transactions.categoryId),
            like(schema.transactions.date, `${month}-%`),
          ),
        ),
      this.db
        .select({ accountId: schema.pendingTransactions.accountId, importId: schema.pendingTransactions.importId })
        .from(schema.pendingTransactions)
        .innerJoin(schema.accounts, eq(schema.pendingTransactions.accountId, schema.accounts.id))
        .where(
          and(
            eq(schema.accounts.onBudget, true),
            isNull(schema.pendingTransactions.categoryId),
            // Paired with one typed in, it has that one's category.
            sql`not exists (select 1 from ${schema.transactions} typed where typed.account_id = ${schema.pendingTransactions.accountId}
              and typed.pending_import_id = ${schema.pendingTransactions.importId} and typed.awaiting_bank)`,
          ),
        ),
    ]);
    return {
      transactions: transactions.map((row) => row.id),
      pending: pending.map((row) => `${row.accountId}:${row.importId}`),
    };
  }

  // Payees

  /** Every payee in use, most used first, with how many rules rename other payees to it. */
  async listPayees(): Promise<PayeeSummary[]> {
    const [rows, rules] = await Promise.all([
      this.db
        .select({
          name: schema.transactions.payee,
          count: sql<number>`count(*)::int`,
          lastDate: sql<string>`max(${schema.transactions.date})`,
        })
        .from(schema.transactions)
        .where(sql`${schema.transactions.payee} <> ''`)
        .groupBy(schema.transactions.payee)
        .orderBy(desc(sql`count(*)`), asc(schema.transactions.payee)),
      this.listRules(),
    ]);
    return rows.map((row) => ({ ...row, renamedFrom: rules.filter((rule) => rule.payee === row.name).length }));
  }

  /**
   * Gives every transaction (and pending payment) with one of the payees the
   * new name, and, if asked, adds a rule for each, so later ones get it too.
   */
  async mergePayees({ payees, name, addRules }: MergePayeesInput): Promise<{ renamed: number; rules: Rule[] }> {
    const others = [...new Set(payees)].filter((payee) => payee !== name);
    const renamed = others.length
      ? (
          await this.db
            .update(schema.transactions)
            .set({ payee: name })
            .where(inArray(schema.transactions.payee, others))
            .returning({ id: schema.transactions.id })
        ).length
      : 0;
    if (others.length) {
      await this.db.update(schema.pendingTransactions).set({ payee: name }).where(inArray(schema.pendingTransactions.payee, others));
    }
    const rules: Rule[] = [];
    if (addRules) {
      for (const payee of others.filter((other) => other.trim() !== '')) {
        rules.push(
          await this.createRule({
            name: `Rename ${payee} to ${name}`,
            enabled: true,
            query: `payee = ${quoteValue(payee)}`,
            categoryId: null,
            transferAccountId: null,
            payee: name,
          }),
        );
      }
    }
    return { renamed, rules };
  }

  // Recurring transactions

  async listRecurring(): Promise<RecurringTransaction[]> {
    return this.db
      .select(RECURRING_COLUMNS)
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
      .returning(RECURRING_COLUMNS)) as [RecurringTransaction];
    return row;
  }

  async updateRecurring(recurringId: string, changes: UpdateRecurringInput): Promise<RecurringTransaction> {
    await this.requireCategory(changes.categoryId, true);
    const [row] = await this.db
      .update(schema.recurringTransactions)
      .set(changes)
      .where(eq(schema.recurringTransactions.id, recurringId))
      .returning(RECURRING_COLUMNS);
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
      await this.db
        .update(table)
        .set({ sortOrder: index + 1 })
        .where(eq(table.id, rowId));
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

  /** How the home page is laid out: as saved, with any section added since put at the end. */
  async dashboardLayout(): Promise<DashboardLayout> {
    const saved = await this.getSetting<DashboardLayout>('dashboard');
    if (!saved) return { order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] };
    const known = (list: readonly string[]) =>
      list.filter((id): id is DashboardSection => DASHBOARD_SECTIONS.includes(id as DashboardSection));
    const order = known(saved.order);
    return {
      order: [...order, ...DASHBOARD_SECTIONS.filter((id) => !order.includes(id))],
      hidden: known(saved.hidden),
      categories: saved.categories,
    };
  }

  async setDashboardLayout(layout: DashboardLayout): Promise<DashboardLayout> {
    await this.setSetting('dashboard', layout);
    return this.dashboardLayout();
  }

  async getSetting<T>(key: string): Promise<T | null> {
    const [row] = await this.db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, key));
    return (row?.value as T | undefined) ?? null;
  }

  async setSetting(key: string, value: unknown): Promise<void> {
    await this.db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  }

  /**
   * Takes a lock that lasts until `until`, unless someone else holds one that
   * hasn't run out. True if it's now ours.
   */
  async claimLock(key: string, token: string, now: string, until: string): Promise<boolean> {
    const claimed = await this.db
      .insert(schema.settings)
      .values({ key, value: { token, until } })
      .onConflictDoUpdate({
        target: schema.settings.key,
        set: { value: { token, until } },
        setWhere: sql`${schema.settings.value}->>'until' < ${now}`,
      })
      .returning({ key: schema.settings.key });
    return claimed.length > 0;
  }

  /** Lets go of a lock, if it's still ours. */
  async releaseLock(key: string, token: string): Promise<void> {
    await this.db.delete(schema.settings).where(and(eq(schema.settings.key, key), sql`${schema.settings.value}->>'token' = ${token}`));
  }

  // Pot transfers

  async recordPotTransfer(transfer: Omit<PotTransferRecord, 'id' | 'createdAt'>): Promise<PotTransferRecord> {
    const [row] = await this.db
      .insert(schema.potTransfers)
      .values({ id: id(), ...transfer })
      .returning();
    return row as PotTransferRecord;
  }

  /** Moves the bank took since `since`, newest first. */
  async potTransfersSince(since: string): Promise<PotTransferRecord[]> {
    return (await this.db
      .select()
      .from(schema.potTransfers)
      .where(and(eq(schema.potTransfers.status, 'done'), gte(schema.potTransfers.createdAt, since)))
      .orderBy(desc(schema.potTransfers.createdAt), desc(schema.potTransfers.id))) as PotTransferRecord[];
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
      .where(
        and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.source, 'bank'), eq(schema.transactions.payee, payee)),
      )
      .returning({ id: schema.transactions.id });
    return deleted.length;
  }

  /** Changes an account's starting balance by an amount, so its balance matches the bank's. */
  async adjustStartingBalance(accountId: string, by: number, today: string): Promise<void> {
    const where = and(eq(schema.transactions.accountId, accountId), eq(schema.transactions.importId, STARTING_BALANCE_ID));
    const [existing] = await this.db.select().from(schema.transactions).where(where);
    if (existing) {
      await this.db
        .update(schema.transactions)
        .set({ amount: existing.amount + by })
        .where(where);
      return;
    }
    const [earliest] = await this.db
      .select({ date: schema.transactions.date })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), ON_BOOKS))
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
    const onBudget = and(eq(schema.accounts.onBudget, true), ON_BOOKS);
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
