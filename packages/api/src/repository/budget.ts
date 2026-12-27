import { NEWEST_FIRST, PART_PAYEE } from './shared.ts';
import type { Minor } from '@budget/core';
import {
  type IsoDate,
  type BudgetInput,
  SPLIT_CATEGORY_ID,
  INCOME_CATEGORY_ID,
  type Month,
  type CategoryActivityItem,
  firstDifference,
} from '@budget/core';
import { and, eq, sql, gte, lt, asc } from 'drizzle-orm';
import * as schema from '#src/db/schema.ts';
import { ON_BOOKS } from './shared.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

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

interface CategoryActivityInput {
  month: Month;
  categoryId: string;
  today: IsoDate;
}

export class BudgetStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async budgetInput(today: IsoDate): Promise<BudgetInput> {
    const start = await this.repository.assignments.budgetStart(today);
    const from = `${start}-01`;
    const [groups, categories, assignments, targets, snoozes, givenUp, whole, parts, opening] =
      await Promise.all([
        this.repository.categories.listGroups(),
        this.repository.categories.listCategories(),
        this.repository.assignments.listAssignments(),
        this.repository.targets.listTargets(),
        this.repository.targets.listSnoozes(),
        this.repository.targets.listGivenUp(),
        this.monthTotals(from),
        this.splitMonthTotals(from),
        this.totalBefore(from),
      ]);
    const openingRows =
      opening === 0
        ? []
        : [{ month: start, categoryId: INCOME_CATEGORY_ID, amount: String(opening), count: '1' }];
    const transactions = [...whole, ...parts, ...openingRows].map((row) =>
      toBudgetTransaction(row),
    );
    return { groups, categories, assignments, targets, snoozes, givenUp, transactions };
  }

  public async categoryActivity({
    month,
    categoryId,
    today,
  }: CategoryActivityInput): Promise<CategoryActivityItem[]> {
    await this.repository.categories.requireCategory(categoryId, false);
    if (month < (await this.repository.assignments.budgetStart(today))) {
      return [];
    }
    const [whole, parts] = await Promise.all([
      this.wholeActivity(month, categoryId),
      this.splitActivity(month, categoryId),
    ]);
    return [
      ...whole.map((row) => ({ ...row, split: false })),
      ...parts.map((row) => ({ ...row, split: true })),
    ]
      .toSorted((first, second) =>
        firstDifference(
          second.date.localeCompare(first.date),
          second.createdAt.localeCompare(first.createdAt),
        ),
      )
      .map(({ createdAt: _createdAt, ...item }) => item);
  }

  private monthTotals(from: IsoDate): Promise<MonthTotal[]> {
    const { transactions, accounts } = schema;
    return this.database
      .select({
        month: MONTH.as('month'),
        categoryId: transactions.categoryId,
        amount: sql<string>`sum(${transactions.amount})`,
        count: sql<string>`count(*)`,
      })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(
        and(
          ON_BUDGET,
          gte(transactions.date, from),
          sql`${transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`,
        ),
      )
      .groupBy(sql`month`, transactions.categoryId);
  }

  private splitMonthTotals(from: IsoDate): Promise<MonthTotal[]> {
    const { transactions, transactionSplits, accounts } = schema;
    return this.database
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
    const [before] = await this.database
      .select({ amount: sql<string | null>`sum(${transactions.amount})` })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BUDGET, lt(transactions.date, date)));
    return Number(before?.amount ?? 0);
  }

  private wholeActivity(month: Month, categoryId: string) {
    const { transactions, accounts } = schema;
    return this.database
      .select({
        ...ACTIVITY_COLUMNS,
        id: transactions.id,
        payee: transactions.payee,
        amount: transactions.amount,
      })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BUDGET, sql`${MONTH} = ${month}`, eq(transactions.categoryId, categoryId)))
      .orderBy(...NEWEST_FIRST);
  }

  private splitActivity(month: Month, categoryId: string) {
    const { transactions, transactionSplits, accounts } = schema;
    return this.database
      .select({
        ...ACTIVITY_COLUMNS,
        id: transactionSplits.id,
        payee: PART_PAYEE,
        amount: transactionSplits.amount,
      })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BUDGET, sql`${MONTH} = ${month}`, eq(transactionSplits.categoryId, categoryId)))
      .orderBy(...NEWEST_FIRST, asc(transactionSplits.sortOrder));
  }
}
