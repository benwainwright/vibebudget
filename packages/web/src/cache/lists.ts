import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { Account } from '@budget/core';

export function adjustBalance({
  queryClient,
  accountId,
  delta,
}: {
  queryClient: QueryClient;
  accountId: string;
  delta: number;
}) {
  updateList<Account>({
    queryClient,
    queryKey: ['accounts'],
    change: (accounts) =>
      accounts.map((account) =>
        account.id === accountId ? { ...account, balance: account.balance + delta } : account,
      ),
  });
}

export function updateList<T>({
  queryClient,
  queryKey,
  change,
}: {
  queryClient: QueryClient;
  queryKey: QueryKey;
  change: (list: T[]) => T[];
}) {
  queryClient.setQueryData<T[]>(queryKey, (list) => (list ? change(list) : list));
}

export function inOrder<T extends { id: string }>(
  items: readonly T[],
  ids: readonly string[],
): T[] {
  return ids.flatMap((id) => items.filter((item) => item.id === id));
}
