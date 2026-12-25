import { groupBy, sum } from '@budget/core';
import { PART_PAYEE } from './shared.ts';
import {
  type IsoDate,
  type SpendingReport,
  type ReportKind,
  type ReportActivity,
  type PayeeReport,
  monthRange,
  monthOf,
  INCOME_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  SPLIT_CATEGORY_ID,
} from '@budget/core';
import * as schema from '../db/schema.ts';
import { sql, eq, and, or, inArray, isNull, gte, lte, type SQL, isNotNull, notInArray, lt, gt, not } from 'drizzle-orm';
import { ON_BOOKS, STARTING_BALANCE_ID } from './shared.ts';
import type { Database } from '../db/client.ts';

/** What isn't spending: money coming in, moving between accounts, and a split as a whole. */
const NOT_SPENDING = [INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, SPLIT_CATEGORY_ID];

/**
 * An account's opening balance goes to Ready to Assign as income does, but
 * it's money there already, which nobody was paid.
 */
const STARTING_BALANCE = or(
  sql`${schema.transactions.importId} is not distinct from ${STARTING_BALANCE_ID}`,
  and(eq(schema.transactions.source, 'manual'), eq(schema.transactions.payee, 'Starting balance')),
) as SQL;

/** What counts in each half of the spending report: whole transactions, the parts of split ones, and which way is up. */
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
    whole: and(
      or(
        eq(schema.transactions.categoryId, INCOME_CATEGORY_ID),
        and(isNull(schema.transactions.categoryId), gt(schema.transactions.amount, 0)),
      ),
      not(STARTING_BALANCE),
    ),
    part: eq(schema.transactionSplits.categoryId, INCOME_CATEGORY_ID),
    sign: 1,
  },
};

/** Sums amounts into a row of months for each key: money out counts up, or money in does. */
function byMonth<R extends { month: string; amount: string }, K>(
  months: string[],
  rows: R[],
  keyOf: (row: R) => K,
  sign: 1 | -1 = COUNTED.spending.sign,
) {
  return [...groupBy(rows, keyOf)].map(([key, own]) => {
    const amounts = months.map((month) => sign * sum(own.filter((row) => row.month === month).map((row) => Number(row.amount))) || 0);
    return { key, amounts, total: sum(amounts) };
  });
}

/** Categories picked, but for "none", which has no id. */
const chosenIds = (categories: readonly (string | null)[]): string[] => categories.filter((categoryId) => categoryId !== null);

const ACTIVITY_COLUMNS = {
  transactionId: schema.transactions.id,
  date: schema.transactions.date,
  memo: schema.transactions.memo,
};

const MONTH = sql<string>`substr(${schema.transactions.date}, 1, 7)`;

const COUNT = sql<number>`count(*)::int`;

/** Days a report covers. */
interface ReportDays {
  from: IsoDate;
  to: IsoDate;
}

/** What picks out a report's days, in accounts on the budget. */
const inRange = ({ from, to }: ReportDays) =>
  and(eq(schema.accounts.onBudget, true), ON_BOOKS, gte(schema.transactions.date, from), lte(schema.transactions.date, to));

const monthsOf = ({ from, to }: ReportDays): string[] => monthRange(monthOf(from), monthOf(to));

interface ReportActivityRequest extends ReportDays {
  kind: ReportKind;
  categories: (string | null)[];
}

/** What was spent, on what and with whom. */
export class ReportsStore {
  constructor(private readonly db: Database) {}

  /**
   * What went out of each category between two days, a column a month, and
   * what came in, in accounts on the budget. Transfers are neither. Without a
   * category, money going out counts as spending and money coming in as income.
   */
  async spendingReport(from: IsoDate, to: IsoDate): Promise<SpendingReport> {
    const days = { from, to };
    const [rows, income] = await Promise.all([this.categoryRows('spending', days), this.categoryRows('income', days)]);
    return { months: monthsOf(days), rows, income };
  }

  private async categoryRows(kind: ReportKind, days: ReportDays): Promise<SpendingReport['rows']> {
    const { transactions, transactionSplits, accounts } = schema;
    const { whole, part, sign } = COUNTED[kind];
    const [wholeSums, partSums] = await Promise.all([
      this.db
        .select({ month: MONTH, categoryId: transactions.categoryId, amount: sql<string>`sum(${transactions.amount})` })
        .from(transactions)
        .innerJoin(accounts, eq(transactions.accountId, accounts.id))
        .where(and(inRange(days), whole))
        .groupBy(MONTH, transactions.categoryId),
      this.db
        .select({ month: MONTH, categoryId: transactionSplits.categoryId, amount: sql<string>`sum(${transactionSplits.amount})` })
        .from(transactionSplits)
        .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
        .innerJoin(accounts, eq(transactions.accountId, accounts.id))
        .where(and(inRange(days), part))
        .groupBy(MONTH, transactionSplits.categoryId),
    ]);
    const sums = byMonth(monthsOf(days), [...wholeSums, ...partSums], (row) => row.categoryId, sign);
    return sums.map(({ key, amounts, total }) => ({ categoryId: key, amounts, total }));
  }

  /**
   * The transactions, and parts of split ones, that the spending report adds
   * up for some of its categories between two days, newest first.
   */
  async reportActivity(request: ReportActivityRequest): Promise<ReportActivity[]> {
    const { sign } = COUNTED[request.kind];
    const [transactions, parts] = await Promise.all([this.wholeActivity(request), this.splitActivity(request)]);
    return [...transactions, ...parts]
      .map((row) => ({ ...row, amount: row.amount * sign }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount || a.id.localeCompare(b.id));
  }

  private wholeActivity({ kind, categories, ...days }: ReportActivityRequest) {
    const { transactions, accounts } = schema;
    const inCategory = inArray(transactions.categoryId, chosenIds(categories));
    return this.db
      .select({
        ...ACTIVITY_COLUMNS,
        id: transactions.id,
        payee: transactions.payee,
        categoryId: transactions.categoryId,
        amount: transactions.amount,
      })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(
        and(inRange(days), COUNTED[kind].whole, categories.includes(null) ? or(inCategory, isNull(transactions.categoryId)) : inCategory),
      );
  }

  private splitActivity({ kind, categories, ...days }: ReportActivityRequest) {
    const { transactions, transactionSplits, accounts } = schema;
    return this.db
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
      .where(and(inRange(days), COUNTED[kind].part, inArray(transactionSplits.categoryId, chosenIds(categories))));
  }

  /**
   * What went to each payee between two days, a column a month, the most
   * first. Counted as the spending report counts it; a split's parts go to
   * their own payees, if they have them.
   */
  async payeeReport(from: IsoDate, to: IsoDate): Promise<PayeeReport> {
    const days = { from, to };
    const months = monthsOf(days);
    const [whole, parts] = await Promise.all([this.payeeSums(days), this.splitPayeeSums(days)]);
    const sums = [...whole, ...parts];
    const byPayee = groupBy(sums, (row) => row.payee);
    const countOf = (payee: string) => sum((byPayee.get(payee) as typeof sums).map((row) => row.count));
    const rows = byMonth(months, sums, (row) => row.payee)
      .map(({ key, amounts, total }) => ({ payee: key, amounts, total, count: countOf(key) }))
      .sort((a, b) => b.total - a.total || a.payee.localeCompare(b.payee));
    return { months, rows };
  }

  private payeeSums(days: ReportDays) {
    const { transactions, accounts } = schema;
    return this.db
      .select({ month: MONTH, payee: transactions.payee, amount: sql<string>`sum(${transactions.amount})`, count: COUNT })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(inRange(days), COUNTED.spending.whole))
      .groupBy(MONTH, transactions.payee);
  }

  private splitPayeeSums(days: ReportDays) {
    const { transactions, transactionSplits, accounts } = schema;
    return this.db
      .select({ month: MONTH, payee: PART_PAYEE, amount: sql<string>`sum(${transactionSplits.amount})`, count: COUNT })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(inRange(days), COUNTED.spending.part))
      .groupBy(MONTH, PART_PAYEE);
  }
}
