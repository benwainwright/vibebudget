import { CURSOR_COLUMNS } from './shared.ts';
import {
  type Cursor,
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
import * as schema from '#src/db/schema.ts';
import {
  eq,
  type SQL,
  isNull,
  arrayContains,
  sql,
  asc,
  and,
  gte,
  lte,
  desc,
  getTableColumns,
  inArray,
  like,
} from 'drizzle-orm';
import { NotFoundError } from '#src/errors.ts';
import {
  required,
  definedOnly,
  type SortOrder,
  type TransactionSort,
  type Transaction,
  type IsoDate,
  TRANSFER_CATEGORY_ID,
  SPLIT_CATEGORY_ID,
  type Month,
  type ToCategorise,
  type RecentTransaction,
  isPending,
  valueFor,
  hasText,
} from '@budget/core';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

interface Sorting {
  sort: TransactionSort;
  order: SortOrder;
}

function transactionConditions(filter: TransactionFilter): SQL[] {
  const { transactions } = schema;
  return [
    ON_BOOKS,
    ...(hasText(filter.accountId) ? [eq(transactions.accountId, filter.accountId)] : []),
    ...(filter.uncategorised === true ? [isNull(transactions.categoryId)] : []),
    ...(hasText(filter.tag) ? [arrayContains(transactions.tags, [filter.tag])] : []),
    ...(hasText(filter.potId) ? [eq(transactions.potId, filter.potId)] : []),
    ...(filter.ids
      ? [sql`${transactions.id} = any(string_to_array(${filter.ids.join(',')}, ','))`]
      : []),
  ];
}

function pageStart(cursor: string | undefined, { sort, order }: Sorting) {
  const { transactions } = schema;
  const isKeyed = sort === 'date' && order === 'desc';
  const parts = hasText(cursor) ? decodeCursor(cursor, isKeyed) : null;
  if (parts?.length === CURSOR_COLUMNS) {
    const [date, createdAt, rowId] = parts;
    const position = sql`(${transactions.date}, ${transactions.createdAt}, ${transactions.id}) < (${date}, ${createdAt}::timestamptz, ${rowId})`;
    return { keyed: isKeyed, position, offset: 0 };
  }
  return { keyed: isKeyed, position: undefined, offset: parts?.[0] ?? 0 };
}

function orderingBy({ sort, order }: Sorting) {
  const { transactions } = schema;
  const direction = order === 'asc' ? asc : desc;
  return sort === 'date'
    ? [direction(transactions.date), direction(transactions.createdAt), direction(transactions.id)]
    : [sql`${direction(valueFor(SORT_COLUMNS, sort))} nulls last`, ...NEWEST_FIRST];
}

interface PageTransactionsInput {
  filter: TransactionFilter;
  limit: number;
  cursor?: string | undefined;
  transactionOrder?: TransactionOrder;
}

export class TransactionsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async transactionRow(transactionId: string): Promise<TransactionRow> {
    const [row] = await this.database
      .select()
      .from(schema.transactions)
      .where(eq(schema.transactions.id, transactionId));
    if (!row) {
      throw new NotFoundError('Transaction', transactionId);
    }
    return row;
  }

  public async listTags(): Promise<TagCount[]> {
    const tag = sql<string>`unnest(${schema.transactions.tags})`.as('tag');
    const tagged = this.database.select({ tag }).from(schema.transactions).as('tagged');
    const rows = await this.database
      .select({ tag: tagged.tag, count: sql<number>`count(*)::int` })
      .from(tagged)
      .groupBy(tagged.tag)
      .orderBy(asc(tagged.tag));
    return rows;
  }

  public async searchable(filter: TransactionFilter): Promise<Transaction[]> {
    return this.repository.splits.withSplits(await this.listTransactions(filter));
  }

  public async listTransactions(filter: TransactionFilter = {}): Promise<Transaction[]> {
    const conditions = transactionConditions(filter);
    const rows = await this.database
      .select()
      .from(schema.transactions)
      .where(and(...conditions))
      .orderBy(...NEWEST_FIRST);
    return rows.map((row) => toTransaction(row));
  }

  public async scheduleCandidates(from: IsoDate, to: IsoDate): Promise<Transaction[]> {
    const rows = await this.database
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
    return rows.map((row) => toTransaction(row));
  }

  public async pageTransactions({
    filter,
    limit,
    cursor,
    transactionOrder: { sort = 'date', order = 'desc' } = {},
  }: PageTransactionsInput): Promise<TransactionPage> {
    const { keyed, position, offset } = pageStart(cursor, { sort, order });
    const rows = await this.database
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
    const nextPage: Cursor =
      keyed && last ? [last.date, last.createdAt, last.id] : [offset + limit];
    return {
      items: await this.withBalances(items),
      nextCursor: last ? encodeCursor(nextPage) : null,
    };
  }

  public async getTransaction(transactionId: string): Promise<Transaction> {
    const [first] = await this.repository.splits.withSplits([
      toTransaction(await this.transactionRow(transactionId)),
    ]);
    return required(first);
  }

  public async ledgerSince(
    accountId: string,
    date: string,
  ): Promise<{ importId: string | null; date: string; amount: number; payee: string }[]> {
    return this.database
      .select({
        importId: schema.transactions.importId,
        date: schema.transactions.date,
        amount: schema.transactions.amount,
        payee: schema.transactions.payee,
      })
      .from(schema.transactions)
      .where(
        and(eq(schema.transactions.accountId, accountId), gte(schema.transactions.date, date)),
      );
  }

  public async toCategorise(month: Month): Promise<ToCategorise[]> {
    const [transactions, pending] = await Promise.all([
      this.uncategorised(month),
      this.uncategorisedPending(),
    ]);
    return [
      ...transactions.map(({ id, ...row }) => ({ key: id, importId: null, ...row })),
      ...pending.map((row) => ({ key: `pending:${row.accountId}:${row.importId}`, ...row })),
    ];
  }

  public async recentTransactions(limit: number, today: IsoDate): Promise<RecentTransaction[]> {
    const start = await this.repository.assignments.budgetStart(today);
    const [latest, waiting, pending] = await Promise.all([
      this.latest(limit),
      this.uncategorisedSince(`${start}-01`),
      this.repository.pending.listPending(),
    ]);
    const listed = new Set(latest.map((row) => row.id));
    const stays = new Set(waiting.map((row) => row.id));
    const rows = [...latest, ...waiting.filter((row) => !listed.has(row.id))];
    return [
      ...pending.filter((payment) => payment.categoryId !== TRANSFER_CATEGORY_ID),
      ...(await this.repository.splits.withSplits(rows.map((row) => toTransaction(row)))),
    ]
      .toSorted((first, second) => second.date.localeCompare(first.date))
      .filter(
        (item, index) =>
          index < limit || (isPending(item) ? item.categoryId === null : stays.has(item.id)),
      );
  }

  private async withBalances(rows: readonly TransactionRow[]): Promise<Transaction[]> {
    const [balances, transactions] = await Promise.all([
      this.runningBalances(rows.map((row) => row.id)),
      this.repository.splits.withSplits(rows.map((row) => toTransaction(row))),
    ]);
    return transactions.map((transaction) => ({
      ...transaction,
      ...definedOnly({ balance: balances.get(transaction.id) }),
    }));
  }

  private async runningBalances(transactionIds: string[]): Promise<Map<string, number>> {
    if (transactionIds.length === 0) {
      return new Map();
    }
    const before = sql`(select coalesce(sum(earlier.amount), 0) from ${schema.transactions} earlier
      where earlier.account_id = ${schema.transactions.accountId} and not earlier.awaiting_bank
      and (earlier.date, earlier.created_at, earlier.id) <= (${schema.transactions.date}, ${schema.transactions.createdAt}, ${schema.transactions.id}))`;
    const rows = await this.database
      .select({ id: schema.transactions.id, balance: sql<string>`${before}` })
      .from(schema.transactions)
      .where(inArray(schema.transactions.id, transactionIds));
    return new Map(rows.map((row) => [row.id, Number(row.balance)]));
  }

  private uncategorised(month: Month) {
    const { transactions, accounts } = schema;
    const { id, accountId, date, amount, payee, memo } = transactions;
    return this.database
      .select({ id, accountId, date, amount, payee, memo })
      .from(transactions)
      .innerJoin(accounts, eq(accountId, accounts.id))
      .where(
        and(
          eq(accounts.onBudget, true),
          ON_BOOKS,
          isNull(transactions.categoryId),
          like(date, `${month}-%`),
        ),
      )
      .orderBy(asc(date), asc(id));
  }

  private uncategorisedPending() {
    const { transactions, pendingTransactions, accounts } = schema;
    const { accountId, importId, date, amount, payee, memo } = pendingTransactions;
    const unpaired = sql`not exists (select 1 from ${transactions} typed where typed.account_id = ${accountId}
      and typed.pending_import_id = ${importId} and typed.awaiting_bank)`;
    return this.database
      .select({ accountId, importId, date, amount, payee, memo })
      .from(pendingTransactions)
      .innerJoin(accounts, eq(accountId, accounts.id))
      .where(and(eq(accounts.onBudget, true), isNull(pendingTransactions.categoryId), unpaired))
      .orderBy(asc(date), asc(importId));
  }

  private latest(limit: number): Promise<TransactionRow[]> {
    return this.database
      .select()
      .from(schema.transactions)
      .where(
        and(
          ON_BOOKS,
          sql`${schema.transactions.categoryId} is distinct from ${TRANSFER_CATEGORY_ID}`,
        ),
      )
      .orderBy(...NEWEST_FIRST)
      .limit(limit);
  }

  private uncategorisedSince(date: IsoDate): Promise<TransactionRow[]> {
    return this.database
      .select()
      .from(schema.transactions)
      .where(
        and(ON_BOOKS, isNull(schema.transactions.categoryId), gte(schema.transactions.date, date)),
      )
      .orderBy(...NEWEST_FIRST);
  }
}
