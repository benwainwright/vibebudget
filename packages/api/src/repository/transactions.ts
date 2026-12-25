import { CURSOR_COLUMNS } from './shared.ts';
import {
  type TransactionRow,
  type TransactionFilter,
  ON_BOOKS,
  type TagCount,
  NEWEST_FIRST,
  toTransaction,
  type TransactionOrder,
  type TransactionPage,
  decodeCursor,
  SORT_COLUMNS,
  encodeCursor,
} from './shared.ts';
import * as schema from '../db/schema.ts';
import { eq, type SQL, isNull, arrayContains, sql, asc, and, gte, lte, desc, getTableColumns, inArray, like } from 'drizzle-orm';
import { NotFoundError } from '../errors.ts';
import {
  type Transaction,
  type IsoDate,
  TRANSFER_CATEGORY_ID,
  SPLIT_CATEGORY_ID,
  type Month,
  type ToCategorise,
  type RecentTransaction,
  isPending,
} from '@budget/core';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

function transactionConditions(filter: TransactionFilter): SQL[] {
  const { transactions } = schema;
  return [
    ON_BOOKS,
    ...(filter.accountId ? [eq(transactions.accountId, filter.accountId)] : []),
    ...(filter.uncategorised ? [isNull(transactions.categoryId)] : []),
    ...(filter.tag ? [arrayContains(transactions.tags, [filter.tag])] : []),
    ...(filter.potId ? [eq(transactions.potId, filter.potId)] : []),
    // One parameter however many there are; ids never have commas.
    ...(filter.ids ? [sql`${transactions.id} = any(string_to_array(${filter.ids.join(',')}, ','))`] : []),
  ];
}

/**
 * Where a page carries on from. Newest first, that's the last row; any other way, a count of rows.
 */
function pageStart(cursor: string | undefined, { sort, order }: Required<TransactionOrder>) {
  const { transactions } = schema;
  const keyed = sort === 'date' && order === 'desc';
  const parts = cursor ? decodeCursor(cursor, keyed) : null;
  if (parts?.length === CURSOR_COLUMNS) {
    const [date, createdAt, rowId] = parts;
    const position = sql`(${transactions.date}, ${transactions.createdAt}, ${transactions.id}) < (${date}, ${createdAt}::timestamptz, ${rowId})`;
    return { keyed, position, offset: 0 };
  }
  return { keyed, position: undefined, offset: parts?.[0] ?? 0 };
}

function orderingBy({ sort, order }: Required<TransactionOrder>) {
  const { transactions } = schema;
  const direction = order === 'asc' ? asc : desc;
  if (sort === 'date') return [direction(transactions.date), direction(transactions.createdAt), direction(transactions.id)];
  return [sql`${direction(SORT_COLUMNS[sort])} nulls last`, ...NEWEST_FIRST];
}

/** Listing and searching transactions. */
export class TransactionsStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  async transactionRow(transactionId: string): Promise<TransactionRow> {
    const [row] = await this.db.select().from(schema.transactions).where(eq(schema.transactions.id, transactionId));
    if (!row) throw new NotFoundError('Transaction', transactionId);
    return row;
  }

  /** Every tag in use, alphabetically, with how many transactions have it. */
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
    return this.repository.splits.withSplits(await this.listTransactions(filter));
  }

  async listTransactions(filter: TransactionFilter = {}): Promise<Transaction[]> {
    const conditions = transactionConditions(filter);
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(and(...conditions))
      .orderBy(...NEWEST_FIRST);
    return rows.map(toTransaction);
  }

  /**
   * The transactions a scan for repeating payments looks at: from `from` to
   * `to`, not already part of a schedule, a transfer or a split, and with a
   * payee and an amount. Picked out here rather than after reading every
   * transaction, as the home page runs this scan each time it shows.
   */
  async scheduleCandidates(from: IsoDate, to: IsoDate): Promise<Transaction[]> {
    const rows = await this.db
      .select()
      .from(schema.transactions)
      .where(
        and(
          ON_BOOKS,
          gte(schema.transactions.date, from),
          lte(schema.transactions.date, to),
          isNull(schema.transactions.recurringId),
          isNull(schema.transactions.transferAccountId),
          sql`${schema.transactions.categoryId} is distinct from ${TRANSFER_CATEGORY_ID}`,
          sql`${schema.transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`,
          sql`${schema.transactions.amount} <> 0`,
          sql`${schema.transactions.payee} <> ''`,
        ),
      )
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
    const { keyed, position, offset } = pageStart(cursor, { sort, order });
    const rows = await this.db
      .select(getTableColumns(schema.transactions))
      .from(schema.transactions)
      .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
      .leftJoin(schema.categories, eq(schema.transactions.categoryId, schema.categories.id))
      .where(and(...transactionConditions(filter), position))
      .orderBy(...orderingBy({ sort, order }))
      .limit(limit + 1)
      .offset(offset);
    const items = rows.slice(0, limit);
    const last = rows.length > limit ? items.at(-1) : undefined;
    const nextCursor = last ? encodeCursor(keyed ? [last.date, last.createdAt, last.id] : [offset + limit]) : null;
    return { items: await this.withBalances(items), nextCursor };
  }

  private async withBalances(rows: readonly TransactionRow[]): Promise<Transaction[]> {
    const [balances, transactions] = await Promise.all([
      this.runningBalances(rows.map((row) => row.id)),
      this.repository.splits.withSplits(rows.map(toTransaction)),
    ]);
    return transactions.map((transaction) => ({ ...transaction, balance: balances.get(transaction.id) }));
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

  async getTransaction(transactionId: string): Promise<Transaction> {
    return (await this.repository.splits.withSplits([toTransaction(await this.transactionRow(transactionId))]))[0] as Transaction;
  }

  /** An account's transactions from a date on, with the bank's ids, to compare with what the bank lists. */
  async ledgerSince(accountId: string, date: string): Promise<{ importId: string | null; date: string; amount: number; payee: string }[]> {
    return this.db
      .select({
        importId: schema.transactions.importId,
        date: schema.transactions.date,
        amount: schema.transactions.amount,
        payee: schema.transactions.payee,
      })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), gte(schema.transactions.date, date)));
  }

  /**
   * On-budget transactions in the month with no category, oldest first, then
   * pending card payments with none. A pending payment's key is "pending:",
   * its account and the bank's id for it.
   */
  async toCategorise(month: Month): Promise<ToCategorise[]> {
    const [transactions, pending] = await Promise.all([this.uncategorised(month), this.uncategorisedPending()]);
    return [
      ...transactions.map(({ id, ...row }) => ({ key: id, importId: null, ...row })),
      ...pending.map((row) => ({ key: `pending:${row.accountId}:${row.importId}`, ...row })),
    ];
  }

  private uncategorised(month: Month) {
    const { transactions, accounts } = schema;
    const { id, accountId, date, amount, payee, memo } = transactions;
    return this.db
      .select({ id, accountId, date, amount, payee, memo })
      .from(transactions)
      .innerJoin(accounts, eq(accountId, accounts.id))
      .where(and(eq(accounts.onBudget, true), ON_BOOKS, isNull(transactions.categoryId), like(date, `${month}-%`)))
      .orderBy(asc(date), asc(id));
  }

  private uncategorisedPending() {
    const { transactions, pendingTransactions, accounts } = schema;
    const { accountId, importId, date, amount, payee, memo } = pendingTransactions;
    // Paired with one typed in, it has that one's category.
    const isUnpaired = sql`not exists (select 1 from ${transactions} typed where typed.account_id = ${accountId}
      and typed.pending_import_id = ${importId} and typed.awaiting_bank)`;
    return this.db
      .select({ accountId, importId, date, amount, payee, memo })
      .from(pendingTransactions)
      .innerJoin(accounts, eq(accountId, accounts.id))
      .where(and(eq(accounts.onBudget, true), isNull(pendingTransactions.categoryId), isUnpaired))
      .orderBy(asc(date), asc(importId));
  }

  /**
   * The latest transactions in every account, pending card payments among
   * them, newest first, then any older ones still without a category, which
   * stay until they have one. History from before the budget starts isn't
   * waiting for categories, so it doesn't stay. Transfers, such as moves to
   * and from pots, are left out.
   */
  async recentTransactions(limit: number, today: IsoDate): Promise<RecentTransaction[]> {
    const start = await this.repository.assignments.budgetStart(today);
    const [latest, waiting, pending] = await Promise.all([
      this.latest(limit),
      this.uncategorisedSince(`${start}-01`),
      this.repository.pending.listPending(),
    ]);
    const listed = new Set(latest.map((row) => row.id));
    const stays = new Set(waiting.map((row) => row.id));
    const rows = [...latest, ...waiting.filter((row) => !listed.has(row.id))];
    // On the same day, what's still pending is the newer.
    return [
      ...pending.filter((payment) => payment.categoryId !== TRANSFER_CATEGORY_ID),
      ...(await this.repository.splits.withSplits(rows.map(toTransaction))),
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((item, index) => index < limit || (isPending(item) ? item.categoryId === null : stays.has(item.id)));
  }

  private latest(limit: number): Promise<TransactionRow[]> {
    return this.db
      .select()
      .from(schema.transactions)
      .where(and(ON_BOOKS, sql`${schema.transactions.categoryId} is distinct from ${TRANSFER_CATEGORY_ID}`))
      .orderBy(...NEWEST_FIRST)
      .limit(limit);
  }

  private uncategorisedSince(date: IsoDate): Promise<TransactionRow[]> {
    return this.db
      .select()
      .from(schema.transactions)
      .where(and(ON_BOOKS, isNull(schema.transactions.categoryId), gte(schema.transactions.date, date)))
      .orderBy(...NEWEST_FIRST);
  }
}
