import type { BudgetCategoryLine, Minor, Month } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { assignEach } from './assign-in-budget.ts';
import { withNothingGivenUp } from './given-up-in-budget.ts';
import type { BudgetChange } from './useBudgetChange.ts';

export const buildAssignedReset = (month: Month): BudgetChange<void> => ({
  save: () => unwrap(client.budget[':month'].reset.$post({ param: { month } })),
  show: (budget) => withNothingGivenUp(assignEach(budget, () => 0)),
});

export const buildAvailableReset = (month: Month): BudgetChange<void> => ({
  save: () => unwrap(client.budget[':month']['reset-available'].$post({ param: { month }, json: {} })),
  show: (budget) => assignEach(budget, (category) => category.assigned - category.available),
});

export const computeOverfundedBy = ({ surplus }: BudgetCategoryLine): Minor => Math.max(surplus ?? 0, 0);

function createTakenFrom(categoryIds: readonly string[], amountOf: (category: BudgetCategoryLine) => Minor) {
  return (category: BudgetCategoryLine) => category.assigned - (categoryIds.includes(category.id) ? amountOf(category) : 0);
}

export const buildChosenAvailableReset = (month: Month): BudgetChange<string[]> => ({
  save: (categoryIds) => unwrap(client.budget[':month']['reset-available'].$post({ param: { month }, json: { categoryIds } })),
  show: (budget, categoryIds) =>
    assignEach(
      budget,
      createTakenFrom(categoryIds, (category) => category.available),
    ),
});

export const buildChosenOverfundedReset = (month: Month): BudgetChange<string[]> => ({
  save: (categoryIds) => unwrap(client.budget[':month']['reset-overfunded'].$post({ param: { month }, json: { categoryIds } })),
  show: (budget, categoryIds) => assignEach(budget, createTakenFrom(categoryIds, computeOverfundedBy)),
});
