import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { Account } from '@budget/core';

export function adjustBalance({ queryClient, accountId, delta }: { queryClient: QueryClient; accountId: string; delta: number }) {
  updateList<Account>({
    queryClient,
    queryKey: ['accounts'],
    change: (accounts) =>
      accounts.map((account) => (account.id === accountId ? { ...account, balance: account.balance + delta } : account)),
  });
}

export function updateList<Value>({
  queryClient,
  queryKey,
  change,
}: {
  queryClient: QueryClient;
  queryKey: QueryKey;
  change: (list: Value[]) => Value[];
}) {
  queryClient.setQueryData<Value[]>(queryKey, (list) => (list ? change(list) : list));
}

export function listInOrder<Value extends { id: string }>(items: readonly Value[], ids: readonly string[]): Value[] {
  return ids.flatMap((id) => items.filter((item) => item.id === id));
}
