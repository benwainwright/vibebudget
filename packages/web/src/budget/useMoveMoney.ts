import { useOptimistic } from '../queries/useOptimistic.ts';
import type { Minor, BudgetMonth } from '@budget/core';
import { unwrap } from '../api/unwrap.ts';
import { client } from '../api/client.ts';
import { moveInBudget } from './assign-in-budget.ts';

export function useMoveMoney(month: string) {
  return useOptimistic({
    mutationFn: (input: { fromCategoryId: string; toCategoryId: string; amount: Minor }) =>
      unwrap(client.budget[':month'].move.$post({ param: { month }, json: input })),
    affects: [['budget'], ['dashboard']],
    update: (queryClient, input) => queryClient.setQueryData<BudgetMonth>(['budget', month], (data) => data && moveInBudget(data, input)),
  });
}
