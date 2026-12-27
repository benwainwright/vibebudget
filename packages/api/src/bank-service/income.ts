import { hasText, INCOME_CATEGORY_ID } from '@budget/core';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { IncomeArrived } from './types.ts';

interface IncomeInInput {
  repository: Repository;
  booked: readonly ImportedTransaction[];
  added: ReadonlySet<string>;
}

export async function incomeIn({
  repository,
  booked,
  added,
}: IncomeInInput): Promise<IncomeArrived[]> {
  const schedules = await repository.schedules.listRecurring();
  const salaries = new Set(
    schedules.filter((schedule) => schedule.isSalary).map((schedule) => schedule.id),
  );
  const isIncome = ({ categoryId, recurringId }: ImportedTransaction) =>
    categoryId === INCOME_CATEGORY_ID || (hasText(recurringId) && salaries.has(recurringId));
  return booked
    .filter(
      (transaction) =>
        added.has(transaction.importId) && transaction.amount > 0 && isIncome(transaction),
    )
    .map(({ date, payee, amount }) => ({ date, payee, amount }));
}

export const incomeResult = (income: IncomeArrived[]): { income?: IncomeArrived[] } =>
  income.length > 0 ? { income } : {};
