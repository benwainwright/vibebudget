import { soonestFirst, type Account, type Dashboard, type ExpectedPayment, type RecentTransaction, type Transaction } from '@budget/core';
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import type { TransactionFilters } from './queries.ts';

/**
 * Helpers that change cached data the way a write will change the server's,
 * so optimistic writes can show their result before the server answers.
 */

/**
 * Where lists of transactions are kept, by their filters. Optimistic writes
 * edit everything here as a list, so anything else that changes with
 * transactions goes under 'transactions' but not under this.
 */
export const TRANSACTION_LISTS = ['transactions', 'list'] as const;

const TEMP = 'optimistic-';

/** An id for something created on screen before the server has saved it. */
export const tempId = () => `${TEMP}${crypto.randomUUID()}`;

/** True for something the server hasn't saved yet. It can't be edited until it has. */
export const isUnsaved = (id: string) => id.startsWith(TEMP);

interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}
type TransactionPages = InfiniteData<TransactionPage, string | null>;

function fits(transaction: Transaction, filters: TransactionFilters): boolean {
  return !filters.accountId || transaction.accountId === filters.accountId;
}

function eachTransactionList(queryClient: QueryClient, change: (pages: TransactionPages, filters: TransactionFilters) => TransactionPages) {
  for (const [queryKey, data] of queryClient.getQueriesData<TransactionPages>({ queryKey: TRANSACTION_LISTS })) {
    if (data) queryClient.setQueryData(queryKey, change(data, queryKey[2] as TransactionFilters));
  }
}

/** Changes cached transactions. Returning null removes one; one that no longer fits a list's filter leaves it. */
export function updateTransactions(queryClient: QueryClient, change: (transaction: Transaction) => Transaction | null) {
  eachTransactionList(queryClient, (data, filters) => ({
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.flatMap((transaction) => {
        const next = change(transaction);
        return next && fits(next, filters) ? [next] : [];
      }),
    })),
  }));
}

/** Changes the cached balance of an account. */
export function adjustBalance(queryClient: QueryClient, accountId: string, delta: number) {
  updateList<Account>(queryClient, ['accounts'], (accounts) =>
    accounts.map((account) => (account.id === accountId ? { ...account, balance: account.balance + delta } : account)),
  );
}

/** Changes a cached list, if it has loaded. */
export function updateList<T>(queryClient: QueryClient, queryKey: QueryKey, change: (list: T[]) => T[]) {
  queryClient.setQueryData<T[]>(queryKey, (list) => (list ? change(list) : list));
}

/** Where lists of payments coming up are kept, by the days they cover. */
export const UPCOMING_LISTS = ['recurring', 'upcoming'] as const;

/** Changes the cached payments coming up, on the home page and on their own page. Returning null removes one. */
export function updateUpcoming(queryClient: QueryClient, change: (payment: ExpectedPayment) => ExpectedPayment | null) {
  const changed = (list: ExpectedPayment[]) => list.flatMap((payment) => change(payment) ?? []).sort(soonestFirst);
  queryClient.setQueryData<Dashboard>(['dashboard'], (dashboard) => dashboard && { ...dashboard, upcoming: changed(dashboard.upcoming) });
  queryClient.setQueriesData<ExpectedPayment[]>({ queryKey: UPCOMING_LISTS }, (list) => list && changed(list));
}

/** Changes the cached transactions the home page lists. */
export function updateRecent(queryClient: QueryClient, change: (item: RecentTransaction) => RecentTransaction) {
  queryClient.setQueryData<Dashboard>(['dashboard'], (dashboard) => dashboard && { ...dashboard, recent: dashboard.recent.map(change) });
}

/** Puts items in the order of the ids given. */
export function inOrder<T extends { id: string }>(items: readonly T[], ids: readonly string[]): T[] {
  return ids.flatMap((id) => items.filter((item) => item.id === id));
}
