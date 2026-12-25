import { type BudgetMonth, currentMonth, type Dashboard, recentKey, type ToCategorise } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '../../api/client.ts';
import { unwrap } from '../../api/unwrap.ts';
import { spendInBudget } from '../../budget/spend-in-budget.ts';
import { updateRecent } from '../../cache/home-lists.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';

interface Categorising {
  readonly item: ToCategorise;
  readonly categoryId: string;
  readonly isOnBudget: boolean;
}

function saveCategory({ item, categoryId }: Categorising): Promise<unknown> {
  const json = { categoryId, transferAccountId: null };
  return item.importId === null
    ? unwrap(client.transactions[':id'].$patch({ param: { id: item.key }, json }))
    : unwrap(client.pending[':accountId'][':importId'].$put({ param: { accountId: item.accountId, importId: item.importId }, json }));
}

function showCategory(queryClient: QueryClient, { item, categoryId, isOnBudget }: Categorising) {
  queryClient.setQueryData<Dashboard>(
    ['dashboard'],
    (data) => data && { ...data, toCategorise: data.toCategorise.filter((other) => other.key !== item.key) },
  );
  updateRecent(queryClient, (other) => (recentKey(other) === item.key ? { ...other, categoryId } : other));
  if (!isOnBudget || item.importId !== null) {
    return;
  }
  queryClient.setQueryData<BudgetMonth>(
    ['budget', currentMonth()],
    (data) => data && spendInBudget({ budget: data, categoryId, amount: item.amount }),
  );
}

export function useCategorise() {
  return useOptimistic({
    mutationFn: saveCategory,
    affects: [['dashboard'], ['budget'], ['transactions'], ['pending']],
    update: showCategory,
  });
}
