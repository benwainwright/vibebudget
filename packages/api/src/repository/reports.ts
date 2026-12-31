import {
  requirePresent,
  groupBy,
  sum,
  getValue,
  computeFirstDifference,
  type IsoDate,
  type SpendingReport,
  type ReportKind,
  type ReportActivity,
  type PayeeReport,
  type BalanceReport,
  listMonths,
  getMonthOf,
  INCOME_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  SPLIT_CATEGORY_ID,
} from '@budget/core';
import { PART_PAYEE, ON_BOOKS, STARTING_BALANCE_ID } from './shared.ts';
import * as schema from '#src/db/schema.ts';
import { asc, sql, eq, and, or, inArray, isNull, gte, lte, type SQL, isNotNull, notInArray, lt, gt, not } from 'drizzle-orm';
import type { Database } from '#src/db/client.ts';

const NOT_SPENDING = [INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, SPLIT_CATEGORY_ID];

const TYPED_STARTING_BALANCE = and(eq(schema.transactions.source, 'manual'), eq(schema.transactions.payee, 'Starting balance'));

const STARTING_BALANCE = requirePresent(
  or(sql`${schema.transactions.importId} is not distinct from ${STARTING_BALANCE_ID}`, TYPED_STARTING_BALANCE),
);

const UNCATEGORISED_INCOME = and(isNull(schema.transactions.categoryId), gt(schema.transactions.amount, 0));

const COUNTED: Record<ReportKind, { whole: SQL | undefined; part: SQL; sign: 1 | -1 }> = {
  spending: {
    whole: or(
      and(isNotNull(schema.transactions.categoryId), notInArray(schema.transactions.categoryId, NOT_SPENDING)),
      and(isNull(schema.transactions.categoryId), lt(schema.transactions.amount, 0)),
    ),
    part: notInArray(schema.transactionSplits.categoryId, NOT_SPENDING),
    sign: -1,
  },
  income: {
    whole: and(or(eq(schema.transactions.categoryId, INCOME_CATEGORY_ID), UNCATEGORISED_INCOME), not(STARTING_BALANCE)),
    part: eq(schema.transactionSplits.categoryId, INCOME_CATEGORY_ID),
    sign: 1,
  },
};

function groupByMonth<Result extends { month: string; amount: string }, Key>({
  months,
  rows,
  keyOf,
  sign = COUNTED.spending.sign,
}: {
  months: string[];
  rows: Result[];
  keyOf: (row: Result) => Key;
  sign?: 1 | -1;
}) {
  return [...groupBy(rows, keyOf)].map(([key, own]) => {
    const amounts = months.map((month) => {
      const total = sum(own.filter((row) => row.month === month).map((row) => Number(row.amount)));
      return total === 0 ? 0 : sign * total;
    });
    return { key, amounts, total: sum(amounts) };
  });
}

const listChosenIds = (categories: readonly (string | null)[]): string[] => categories.filter((categoryId) => categoryId !== null);

const ACTIVITY_COLUMNS = {
  transactionId: schema.transactions.id,
  date: schema.transactions.date,
  memo: schema.transactions.memo,
  account: schema.accounts.name,
};

const MONTH = sql<string>`substr(${schema.transactions.date}, 1, 7)`;

const COUNT = sql<number>`count(*)::int`;

interface ReportDays {
  from: IsoDate;
  to: IsoDate;
}

const matchDays = ({ from, to }: ReportDays) =>
  and(eq(schema.accounts.onBudget, true), ON_BOOKS, gte(schema.transactions.date, from), lte(schema.transactions.date, to));

const listMonthsOf = ({ from, to }: ReportDays): string[] => listMonths(getMonthOf(from), getMonthOf(to));

interface ReportActivityRequest extends ReportDays {
  kind: ReportKind;
  categories: (string | null)[];
}

export class ReportsStore {
  public constructor(private readonly database: Database) {}

  public async readSpendingReport(from: IsoDate, to: IsoDate): Promise<SpendingReport> {
    const days = { from, to };
    const [rows, income] = await Promise.all([this.listCategoryRows('spending', days), this.listCategoryRows('income', days)]);
    return { months: listMonthsOf(days), rows, income };
  }

  public async reportActivity(request: ReportActivityRequest): Promise<ReportActivity[]> {
    const { sign } = COUNTED[request.kind];
    const [transactions, parts] = await Promise.all([this.listWholeActivity(request), this.splitActivity(request)]);
    return [...transactions, ...parts]
      .map((row) => ({ ...row, amount: row.amount * sign }))
      .toSorted((first, second) =>
        computeFirstDifference(second.date.localeCompare(first.date), second.amount - first.amount, first.id.localeCompare(second.id)),
      );
  }

  public async readPayeeReport(from: IsoDate, to: IsoDate): Promise<PayeeReport> {
    const days = { from, to };
    const months = listMonthsOf(days);
    const [whole, parts] = await Promise.all([this.selectPayeeSums(days), this.splitPayeeSums(days)]);
    const sums = [...whole, ...parts];
    const byPayee = groupBy(sums, (row) => row.payee);
    const countOf = (payee: string) => sum(requirePresent(byPayee.get(payee)).map((row) => row.count));
    const rows = groupByMonth({ months, rows: sums, keyOf: (row) => row.payee })
      .map(({ key, amounts, total }) => ({ payee: key, amounts, total, count: countOf(key) }))
      .toSorted((first, second) => computeFirstDifference(second.total - first.total, first.payee.localeCompare(second.payee)));
    return { months, rows };
  }

  public async readBalanceReport(from: IsoDate, to: IsoDate): Promise<BalanceReport> {
    const { transactions, accounts } = schema;
    const months = listMonthsOf({ from, to });
    const rows = await this.database
      .select({ accountId: accounts.id, name: accounts.name, month: MONTH, amount: sql<string>`sum(${transactions.amount})` })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BOOKS, lte(transactions.date, to)))
      .groupBy(accounts.id, MONTH)
      .orderBy(asc(accounts.createdAt), asc(accounts.name));
    const held = [...groupBy(rows, (row) => row.accountId)].map(([accountId, own]) => ({
      accountId,
      name: requirePresent(own[0]).name,
      balances: months.map((month) => sum(own.filter((row) => row.month <= month).map((row) => Number(row.amount)))),
    }));
    return { months, accounts: held.filter(({ balances }) => balances.some((balance) => balance !== 0)) };
  }

  private async listCategoryRows(kind: ReportKind, days: ReportDays): Promise<SpendingReport['rows']> {
    const { transactions, transactionSplits, accounts } = schema;
    const { whole, part, sign } = getValue(COUNTED, kind);
    const inPeriod = { whole: and(matchDays(days), whole), part: and(matchDays(days), part) };
    const [wholeSums, partSums] = await Promise.all([
      this.database
        .select({ month: MONTH, categoryId: transactions.categoryId, amount: sql<string>`sum(${transactions.amount})` })
        .from(transactions)
        .innerJoin(accounts, eq(transactions.accountId, accounts.id))
        .where(inPeriod.whole)
        .groupBy(MONTH, transactions.categoryId),
      this.database
        .select({ month: MONTH, categoryId: transactionSplits.categoryId, amount: sql<string>`sum(${transactionSplits.amount})` })
        .from(transactionSplits)
        .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
        .innerJoin(accounts, eq(transactions.accountId, accounts.id))
        .where(inPeriod.part)
        .groupBy(MONTH, transactionSplits.categoryId),
    ]);
    const sums = groupByMonth({ months: listMonthsOf(days), rows: [...wholeSums, ...partSums], keyOf: (row) => row.categoryId, sign });
    return sums.map(({ key, amounts, total }) => ({ categoryId: key, amounts, total }));
  }

  private listWholeActivity({ kind, categories, ...days }: ReportActivityRequest) {
    const { transactions, accounts } = schema;
    const inCategory = inArray(transactions.categoryId, listChosenIds(categories));
    const uncategorised = categories.includes(null) ? isNull(transactions.categoryId) : undefined;
    return this.database
      .select({
        ...ACTIVITY_COLUMNS,
        id: transactions.id,
        payee: transactions.payee,
        categoryId: transactions.categoryId,
        amount: transactions.amount,
      })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(matchDays(days), getValue(COUNTED, kind).whole, or(inCategory, uncategorised)));
  }

  private splitActivity({ kind, categories, ...days }: ReportActivityRequest) {
    const { transactions, transactionSplits, accounts } = schema;
    const { part } = getValue(COUNTED, kind);
    const chosen = listChosenIds(categories);
    return this.database
      .select({
        ...ACTIVITY_COLUMNS,
        id: transactionSplits.id,
        payee: PART_PAYEE,
        categoryId: transactionSplits.categoryId,
        amount: transactionSplits.amount,
      })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(matchDays(days), part, inArray(transactionSplits.categoryId, chosen)));
  }

  private selectPayeeSums(days: ReportDays) {
    const { transactions, accounts } = schema;
    return this.database
      .select({ month: MONTH, payee: transactions.payee, amount: sql<string>`sum(${transactions.amount})`, count: COUNT })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(matchDays(days), COUNTED.spending.whole))
      .groupBy(MONTH, transactions.payee);
  }

  private splitPayeeSums(days: ReportDays) {
    const { transactions, transactionSplits, accounts } = schema;
    return this.database
      .select({ month: MONTH, payee: PART_PAYEE, amount: sql<string>`sum(${transactionSplits.amount})`, count: COUNT })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(matchDays(days), COUNTED.spending.part))
      .groupBy(MONTH, PART_PAYEE);
  }
}
