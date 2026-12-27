import { sentOnce } from '#src/offline/sent-once.ts';
import { categorising } from '#src/offline/describe-change.ts';
import {
  type BudgetMonth,
  currentMonth,
  type Dashboard,
  recentKey,
  type ToCategorise,
} from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { spendInBudget } from '#src/budget/spend-in-budget.ts';
import { updateRecent } from '#src/cache/home-lists.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

interface Categorising {
  readonly item: ToCategorise;
  readonly categoryId: string;
  readonly isOnBudget: boolean;
}

function saveCategory({ item, categoryId }: Categorising): Promise<unknown> {
  const json = { categoryId, transferAccountId: null };
  return item.importId === null
    ? unwrap(client.transactions[':id'].$patch({ param: { id: item.key }, json }, sentOnce()))
    : unwrap(
        client.pending[':accountId'][':importId'].$put(
          { param: { accountId: item.accountId, importId: item.importId }, json },
          sentOnce(),
        ),
      );
}

function showCategory(queryClient: QueryClient, { item, categoryId, isOnBudget }: Categorising) {
  queryClient.setQueryData<Dashboard>(
    ['dashboard'],
    (data) =>
      data && {
        ...data,
        toCategorise: data.toCategorise.filter((other) => other.key !== item.key),
      },
  );
  updateRecent(queryClient, (other) =>
    recentKey(other) === item.key ? { ...other, categoryId } : other,
  );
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
    kept: ({ item, categoryId }, queryClient) => ({
      label: categorising({ queryClient, item, choice: { categoryId, transferAccountId: null } }),
      ...(item.importId === null && { was: { categoryId: null } }),
    }),
  });
}
