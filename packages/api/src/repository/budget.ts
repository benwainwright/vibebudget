import { NEWEST_FIRST, PART_PAYEE } from './shared.ts';
import type { Minor } from '@budget/core';
import { type IsoDate, type BudgetInput, SPLIT_CATEGORY_ID, INCOME_CATEGORY_ID, type Month, type CategoryActivityItem } from '@budget/core';
import { and, eq, sql, gte, lt, asc } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { ON_BOOKS } from './shared.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** A month's total for a category, as the database gives it. */
interface MonthTotal {
  month: string;
  categoryId: string | null;
  amount: string;
  count: string;
}

const ON_BUDGET = and(eq(schema.accounts.onBudget, true), ON_BOOKS);
const MONTH = sql<string>`substr(${schema.transactions.date}, 1, 7)`;

const ACTIVITY_COLUMNS = {
  date: schema.transactions.date,
  createdAt: schema.transactions.createdAt,
  account: schema.accounts.name,
};

const toBudgetTransaction = ({ month, categoryId, amount, count }: MonthTotal) => ({
  date: `${month}-01`,
  categoryId,
  amount: Number(amount),
  count: Number(count),
});

/** What the budget maths needs. */
export class BudgetStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  /**
   * Everything the budget maths needs. Spending before the budget starts
   * would otherwise show as years of overspending, so it is folded, with
   * everything else before the start, into one opening amount of income.
   */
  async budgetInput(today: IsoDate): Promise<BudgetInput> {
    const start = await this.repository.assignments.budgetStart(today);
    const from = `${start}-01`;
    const [groups, categories, assignments, targets, snoozes, whole, parts, opening] = await Promise.all([
      this.repository.categories.listGroups(),
      this.repository.categories.listCategories(),
      this.repository.assignments.listAssignments(),
      this.repository.targets.listTargets(),
      this.repository.targets.listSnoozes(),
      this.monthTotals(from),
      this.splitMonthTotals(from),
      this.totalBefore(from),
    ]);
    const openingRows = opening === 0 ? [] : [{ month: start, categoryId: INCOME_CATEGORY_ID, amount: String(opening), count: '1' }];
    const transactions = [...whole, ...parts, ...openingRows].map(toBudgetTransaction);
    return { groups, categories, assignments, targets, snoozes, transactions };
  }

  /** What went in and out of each category each month, summed in the database, so the budget never loads every transaction. */
  private monthTotals(from: IsoDate): Promise<MonthTotal[]> {
    const { transactions, accounts } = schema;
    return this.db
      .select({
        month: MONTH.as('month'),
        categoryId: transactions.categoryId,
        amount: sql<string>`sum(${transactions.amount})`,
        count: sql<string>`count(*)`,
      })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BUDGET, gte(transactions.date, from), sql`${transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`))
      .groupBy(sql`month`, transactions.categoryId);
  }

  /** The parts of split transactions, which count towards their own categories. */
  private splitMonthTotals(from: IsoDate): Promise<MonthTotal[]> {
    const { transactions, transactionSplits, accounts } = schema;
    return this.db
      .select({
        month: MONTH.as('month'),
        categoryId: transactionSplits.categoryId,
        amount: sql<string>`sum(${transactionSplits.amount})`,
        count: sql<string>`count(*)`,
      })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BUDGET, gte(transactions.date, from)))
      .groupBy(sql`month`, transactionSplits.categoryId);
  }

  private async totalBefore(date: IsoDate): Promise<Minor> {
    const { transactions, accounts } = schema;
    const [before] = await this.db
      .select({ amount: sql<string | null>`sum(${transactions.amount})` })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BUDGET, lt(transactions.date, date)));
    return Number(before?.amount ?? 0);
  }

  /**
   * What a category's activity in a month is made of, newest first. Counted
   * as `budgetInput` counts it, so it adds up to the amount on the budget:
   * nothing from before the budget starts, which is part of its opening money.
   */
  async categoryActivity(month: Month, categoryId: string, today: IsoDate): Promise<CategoryActivityItem[]> {
    await this.repository.categories.requireCategory(categoryId, false);
    if (month < (await this.repository.assignments.budgetStart(today))) return [];
    const [whole, parts] = await Promise.all([this.wholeActivity(month, categoryId), this.splitActivity(month, categoryId)]);
    return [...whole.map((row) => ({ ...row, split: false })), ...parts.map((row) => ({ ...row, split: true }))]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .map(({ createdAt: _, ...item }) => item);
  }

  private wholeActivity(month: Month, categoryId: string) {
    const { transactions, accounts } = schema;
    return this.db
      .select({ ...ACTIVITY_COLUMNS, id: transactions.id, payee: transactions.payee, amount: transactions.amount })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BUDGET, sql`${MONTH} = ${month}`, eq(transactions.categoryId, categoryId)))
      .orderBy(...NEWEST_FIRST);
  }

  private splitActivity(month: Month, categoryId: string) {
    const { transactions, transactionSplits, accounts } = schema;
    return this.db
      .select({ ...ACTIVITY_COLUMNS, id: transactionSplits.id, payee: PART_PAYEE, amount: transactionSplits.amount })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BUDGET, sql`${MONTH} = ${month}`, eq(transactionSplits.categoryId, categoryId)))
      .orderBy(...NEWEST_FIRST, asc(transactionSplits.sortOrder));
  }
}
