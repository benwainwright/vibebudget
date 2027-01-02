import { NEWEST_FIRST, PART_PAYEE, ON_BOOKS } from './shared.ts';
import {
  type IsoDate,
  type BudgetInput,
  SPLIT_CATEGORY_ID,
  INCOME_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type Month,
  type CategoryActivityItem,
  computeFirstDifference,
  type EverydaySpending,
} from '@budget/core';
import { and, between, eq, sql, gt, gte, isNull, lt, lte, asc, ne, or, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import * as schema from '#src/db/schema.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

interface MonthTotal {
  month: string;
  categoryId: string | null;
  amount: string;
  count: string;
  isCash: boolean;
}

interface SpendingTotal extends MonthTotal {
  purchases: string;
}

type OpeningTotal = Pick<MonthTotal, 'amount' | 'isCash'>;

const ON_BUDGET = and(eq(schema.accounts.onBudget, true), ON_BOOKS);
const MONTH = sql<string>`substr(${schema.transactions.date}, 1, 7)`;

const FROM_CASH = sql<boolean>`${schema.accounts.type} = 'cash'`;

type Categorised = typeof schema.transactions | typeof schema.transactionSplits;

const { withdrawalCategories } = schema;
const cashAccounts = alias(schema.accounts, 'cash_accounts');

const selectWithdrawalCategory = ({ categoryId, transferAccountId }: Categorised) =>
  and(
    eq(cashAccounts.id, transferAccountId),
    eq(categoryId, TRANSFER_CATEGORY_ID),
    eq(cashAccounts.type, 'cash'),
    eq(cashAccounts.onBudget, true),
    ne(schema.accounts.type, 'cash'),
  );

const IN_FORCE = and(
  eq(withdrawalCategories.accountId, cashAccounts.id),
  lte(withdrawalCategories.fromMonth, MONTH),
  or(isNull(withdrawalCategories.untilMonth), gt(withdrawalCategories.untilMonth, MONTH)),
);

const selectBudgetCategory = ({ categoryId }: Categorised) =>
  sql<string | null>`coalesce(${withdrawalCategories.categoryId}, ${categoryId})`;

const ACTIVITY_COLUMNS = {
  date: schema.transactions.date,
  createdAt: schema.transactions.createdAt,
  account: schema.accounts.name,
};

const buildOpeningRow = (month: Month, { amount, isCash }: OpeningTotal): MonthTotal => ({
  month,
  categoryId: INCOME_CATEGORY_ID,
  amount,
  count: '1',
  isCash,
});

const toBudgetTransaction = ({ month, categoryId, amount, count }: MonthTotal) => ({
  date: `${month}-01`,
  categoryId,
  amount: Number(amount),
  count: Number(count),
});

const countPurchases = ({ amount }: Categorised) => sql<string>`count(*) filter (where ${amount} < 0)`;

const toEverydaySpending = ({ month, categoryId, amount, purchases, isCash }: SpendingTotal): EverydaySpending[] =>
  categoryId === null || isCash ? [] : [{ month, categoryId, spent: -Number(amount), purchases: Number(purchases) }];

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

  public async readBudgetInput(today: IsoDate): Promise<BudgetInput> {
    const start = await this.repository.assignments.loadBudgetStart(today);
    const from = `${start}-01`;
    const sinceStart = gte(schema.transactions.date, from);
    const [groups, categories, assignments, targets, snoozes, givenUp, whole, parts, opening] = await Promise.all([
      this.repository.categories.listGroups(),
      this.repository.categories.listCategories(),
      this.repository.assignments.listAssignments(),
      this.repository.targets.listTargets(),
      this.repository.targets.listSnoozes(),
      this.repository.targets.listGivenUp(),
      this.listMonthTotals(sinceStart),
      this.splitMonthTotals(sinceStart),
      this.listTotalsBefore(from),
    ]);
    const totals = [...whole, ...parts, ...opening.map((total) => buildOpeningRow(start, total))];
    const cash = totals.filter(({ isCash }) => isCash).map((row) => toBudgetTransaction(row));
    const transactions = totals.filter(({ isCash }) => !isCash).map((row) => toBudgetTransaction(row));
    return { groups, categories, assignments, targets, snoozes, givenUp, transactions, cash };
  }

  public async listCategoryActivity({ month, categoryId, today }: CategoryActivityInput): Promise<CategoryActivityItem[]> {
    await this.repository.categories.requireCategory(categoryId, false);
    if (month < (await this.repository.assignments.loadBudgetStart(today))) {
      return [];
    }
    const [whole, parts] = await Promise.all([this.listWholeActivity(month, categoryId), this.splitActivity(month, categoryId)]);
    return [...whole.map((row) => ({ ...row, split: false })), ...parts.map((row) => ({ ...row, split: true }))]
      .toSorted((first, second) =>
        computeFirstDifference(second.date.localeCompare(first.date), second.createdAt.localeCompare(first.createdAt)),
      )
      .map(({ createdAt: _createdAt, ...item }) => item);
  }

  public async listEverydaySpending(from: IsoDate, to: IsoDate): Promise<EverydaySpending[]> {
    const { date, recurringId } = schema.transactions;
    const everyday = and(between(date, from, to), isNull(recurringId));
    const [whole, parts] = await Promise.all([this.listMonthTotals(everyday), this.splitMonthTotals(everyday)]);
    return [...whole, ...parts].flatMap((total) => toEverydaySpending(total));
  }

  private listMonthTotals(condition: SQL | undefined): Promise<SpendingTotal[]> {
    const { transactions, accounts } = schema;
    return this.database
      .select({
        month: MONTH.as('month'),
        categoryId: selectBudgetCategory(transactions).as('budget_category'),
        amount: sql<string>`sum(${transactions.amount})`,
        count: sql<string>`count(*)`,
        purchases: countPurchases(transactions),
        isCash: FROM_CASH.as('is_cash'),
      })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .leftJoin(cashAccounts, selectWithdrawalCategory(transactions))
      .leftJoin(withdrawalCategories, IN_FORCE)
      .where(and(ON_BUDGET, condition, sql`${transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`))
      .groupBy(sql`month`, sql`budget_category`, sql`is_cash`);
  }

  private splitMonthTotals(condition: SQL | undefined): Promise<SpendingTotal[]> {
    const { transactions, transactionSplits, accounts } = schema;
    return this.database
      .select({
        month: MONTH.as('month'),
        categoryId: selectBudgetCategory(transactionSplits).as('budget_category'),
        amount: sql<string>`sum(${transactionSplits.amount})`,
        count: sql<string>`count(*)`,
        purchases: countPurchases(transactionSplits),
        isCash: FROM_CASH.as('is_cash'),
      })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .leftJoin(cashAccounts, selectWithdrawalCategory(transactionSplits))
      .leftJoin(withdrawalCategories, IN_FORCE)
      .where(and(ON_BUDGET, condition))
      .groupBy(sql`month`, sql`budget_category`, sql`is_cash`);
  }

  private listTotalsBefore(date: IsoDate): Promise<OpeningTotal[]> {
    const { transactions, accounts } = schema;
    return this.database
      .select({ amount: sql<string>`sum(${transactions.amount})`, isCash: FROM_CASH.as('is_cash') })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(ON_BUDGET, lt(transactions.date, date)))
      .groupBy(sql`is_cash`);
  }

  private listWholeActivity(month: Month, categoryId: string) {
    const { transactions, accounts } = schema;
    return this.database
      .select({ ...ACTIVITY_COLUMNS, id: transactions.id, payee: transactions.payee, amount: transactions.amount })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .leftJoin(cashAccounts, selectWithdrawalCategory(transactions))
      .leftJoin(withdrawalCategories, IN_FORCE)
      .where(and(ON_BUDGET, sql`${MONTH} = ${month}`, sql`${selectBudgetCategory(transactions)} = ${categoryId}`))
      .orderBy(...NEWEST_FIRST);
  }

  private splitActivity(month: Month, categoryId: string) {
    const { transactions, transactionSplits, accounts } = schema;
    return this.database
      .select({ ...ACTIVITY_COLUMNS, id: transactionSplits.id, payee: PART_PAYEE, amount: transactionSplits.amount })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .leftJoin(cashAccounts, selectWithdrawalCategory(transactionSplits))
      .leftJoin(withdrawalCategories, IN_FORCE)
      .where(and(ON_BUDGET, sql`${MONTH} = ${month}`, sql`${selectBudgetCategory(transactionSplits)} = ${categoryId}`))
      .orderBy(...NEWEST_FIRST, asc(transactionSplits.sortOrder));
  }
}
