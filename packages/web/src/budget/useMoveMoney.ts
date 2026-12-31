import { sendOnce } from '#src/offline/sent-once.ts';
import { getCategoryNamed } from '#src/offline/describe-change.ts';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { formatMonth } from '@budget/core';
import type { Minor } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { moveInBudget } from './assign-in-budget.ts';
import { useBudgetChange } from './useBudgetChange.ts';

export function useMoveMoney(month: string) {
  return useBudgetChange(month, {
    save: (move: { fromCategoryId: string; toCategoryId: string; amount: Minor }) =>
      unwrap(client.budget[':month'].move.$post({ param: { month }, json: move }, sendOnce())),
    kept: ({ fromCategoryId, toCategoryId, amount }, queryClient) => ({
      label: `Move ${formatMoneyAmount(amount)} from ${getCategoryNamed(queryClient, fromCategoryId)} to ${getCategoryNamed(queryClient, toCategoryId)} in ${formatMonth(month)}`,
    }),
    show: moveInBudget,
    alsoAffects: [['dashboard']],
  });
}
