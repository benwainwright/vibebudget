import { soonestFirst, type Account, type Dashboard, type ExpectedPayment, type RecentTransaction, type Transaction } from '@budget/core';
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import type { TransactionFilters } from './queries.ts';

export const TRANSACTION_LISTS = ['transactions', 'list'] as const;

const TEMP = 'optimistic-';

export const temporaryId = () => `${TEMP}${crypto.randomUUID()}`;

export const isUnsaved = (id: string) => id.startsWith(TEMP);

interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}
type TransactionPages = InfiniteData<TransactionPage, string | null>;

function isListedWith(transaction: Transaction, filters: TransactionFilters): boolean {
  return !filters.accountId || transaction.accountId === filters.accountId;
}

function eachTransactionList(queryClient: QueryClient, change: (pages: TransactionPages, filters: TransactionFilters) => TransactionPages) {
  for (const [queryKey, data] of queryClient.getQueriesData<TransactionPages>({ queryKey: TRANSACTION_LISTS })) {
    if (data) queryClient.setQueryData(queryKey, change(data, queryKey[2] as TransactionFilters));
  }
}

export function updateTransactions(queryClient: QueryClient, change: (transaction: Transaction) => Transaction | null) {
  eachTransactionList(queryClient, (data, filters) => ({
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.flatMap((transaction) => {
        const next = change(transaction);
        return next && isListedWith(next, filters) ? [next] : [];
      }),
    })),
  }));
}

export function adjustBalance({ queryClient, accountId, delta }: { queryClient: QueryClient; accountId: string; delta: number }) {
  updateList<Account>({
    queryClient,
    queryKey: ['accounts'],
    change: (accounts) =>
      accounts.map((account) => (account.id === accountId ? { ...account, balance: account.balance + delta } : account)),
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

export const UPCOMING_LISTS = ['recurring', 'upcoming'] as const;

export function updateUpcoming(queryClient: QueryClient, change: (payment: ExpectedPayment) => ExpectedPayment | null) {
  const changed = (list: ExpectedPayment[]) => list.flatMap((payment) => change(payment) ?? []).toSorted(soonestFirst);
  queryClient.setQueryData<Dashboard>(['dashboard'], (dashboard) => dashboard && { ...dashboard, upcoming: changed(dashboard.upcoming) });
  queryClient.setQueriesData<ExpectedPayment[]>({ queryKey: UPCOMING_LISTS }, (list) => list && changed(list));
}

export function updateRecent(queryClient: QueryClient, change: (item: RecentTransaction) => RecentTransaction) {
  queryClient.setQueryData<Dashboard>(
    ['dashboard'],
    (dashboard) => dashboard && { ...dashboard, recent: dashboard.recent.map((item) => change(item)) },
  );
}

export function inOrder<T extends { id: string }>(items: readonly T[], ids: readonly string[]): T[] {
  return ids.flatMap((id) => items.filter((item) => item.id === id));
}
