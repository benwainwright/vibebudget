import type { Minor } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { moveInBudget } from './assign-in-budget.ts';
import { useBudgetChange } from './useBudgetChange.ts';

export function useMoveMoney(month: string) {
  return useBudgetChange(month, {
    save: (move: { fromCategoryId: string; toCategoryId: string; amount: Minor }) =>
      unwrap(client.budget[':month'].move.$post({ param: { month }, json: move })),
    show: moveInBudget,
    alsoAffects: [['dashboard']],
  });
}
