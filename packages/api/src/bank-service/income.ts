import { INCOME_CATEGORY_ID } from '@budget/core';
import type { ImportedTransaction, Repository } from '../repository/index.ts';
import type { IncomeArrived } from './types.ts';

/** The transactions just added that are income: categorised as income, or matched to your salary. */
export async function incomeIn(
  repository: Repository,
  booked: readonly ImportedTransaction[],
  added: ReadonlySet<string>,
): Promise<IncomeArrived[]> {
  const schedules = await repository.schedules.listRecurring();
  const salaries = new Set(schedules.filter((schedule) => schedule.isSalary).map((schedule) => schedule.id));
  const isIncome = ({ categoryId, recurringId }: ImportedTransaction) =>
    categoryId === INCOME_CATEGORY_ID || salaries.has(recurringId as string);
  return booked
    .filter((transaction) => added.has(transaction.importId) && transaction.amount > 0 && isIncome(transaction))
    .map(({ date, payee, amount }) => ({ date, payee, amount }));
}

/** Income as a sync's result gives it: left out when there's none. */
export const incomeResult = (income: IncomeArrived[]): { income?: IncomeArrived[] } => (income.length > 0 ? { income } : {});
