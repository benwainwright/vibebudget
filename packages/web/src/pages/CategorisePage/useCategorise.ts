import { sendOnce } from '#src/offline/sent-once.ts';
import { getCategorising } from '#src/offline/describe-change.ts';
import { type BudgetMonth, getCurrentMonth, type Dashboard, type ToCategorise } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { spendCashInBudget } from '#src/budget/spend-cash-in-budget.ts';
import { spendInBudget } from '#src/budget/spend-in-budget.ts';
import { updateRecent } from '#src/cache/home-lists.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

interface Categorising {
  readonly item: ToCategorise;
  readonly categoryId: string;
  readonly isOnBudget: boolean;
  readonly isCash: boolean;
}

function saveCategory({ item, categoryId }: Categorising): Promise<unknown> {
  const json = { categoryId, transferAccountId: null };
  return unwrap(client.transactions[':id'].$patch({ param: { id: item.key }, json }, sendOnce()));
}

function showCategory(queryClient: QueryClient, { item, categoryId, isOnBudget, isCash }: Categorising) {
  queryClient.setQueryData<Dashboard>(
    ['dashboard'],
    (data) => data && { ...data, toCategorise: data.toCategorise.filter((other) => other.key !== item.key) },
  );
  updateRecent(queryClient, (other) => (other.id === item.key ? { ...other, categoryId } : other));
  if (!isOnBudget) {
    return;
  }
  const spend = isCash ? spendCashInBudget : spendInBudget;
  queryClient.setQueryData<BudgetMonth>(
    ['budget', getCurrentMonth()],
    (data) => data && spend({ budget: data, categoryId, amount: item.amount }),
  );
}

export function useCategorise() {
  return useOptimistic({
    mutationFn: saveCategory,
    affects: [['dashboard'], ['budget'], ['transactions']],
    update: showCategory,
    kept: ({ item, categoryId }, queryClient) => ({
      label: getCategorising({ queryClient, item, choice: { categoryId, transferAccountId: null } }),
      was: { categoryId: null },
    }),
  });
}
