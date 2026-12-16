import type { Account, Transaction } from '@budget/core';
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import { newestFirst, type TransactionFilters } from './queries.ts';

/**
 * Helpers that change cached data the way a write will change the server's,
 * so optimistic writes can show their result before the server answers.
 */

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
  return (
    (!filters.accountId || transaction.accountId === filters.accountId) &&
    (!filters.uncategorised || transaction.categoryId === null) &&
    (!filters.recurringId || transaction.recurringId === filters.recurringId) &&
    (!filters.month || transaction.date.startsWith(`${filters.month}-`)) &&
    (!filters.tag || transaction.tags.includes(filters.tag))
  );
}

function eachTransactionList(queryClient: QueryClient, change: (pages: TransactionPages, filters: TransactionFilters) => TransactionPages) {
  for (const [queryKey, data] of queryClient.getQueriesData<TransactionPages>({ queryKey: ['transactions'] })) {
    if (data) queryClient.setQueryData(queryKey, change(data, queryKey[1] as TransactionFilters));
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

/**
 * Puts a new transaction into every cached list it belongs in that is newest
 * first. Lists in another order get it when they reload.
 */
export function addTransaction(queryClient: QueryClient, transaction: Transaction) {
  eachTransactionList(queryClient, (data, filters) => {
    if (!fits(transaction, filters) || !newestFirst(filters)) return data;
    let placed = false;
    const pages = data.pages.map((page) => {
      if (placed) return page;
      const at = page.items.findIndex((existing) => existing.date <= transaction.date);
      // Past the end of what has loaded: it will arrive with a later page.
      if (at === -1 && page.nextCursor !== null) return page;
      placed = true;
      const items = [...page.items];
      items.splice(at === -1 ? items.length : at, 0, transaction);
      return { ...page, items };
    });
    return { ...data, pages };
  });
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

/** Puts items in the order of the ids given. */
export function inOrder<T extends { id: string }>(items: readonly T[], ids: readonly string[]): T[] {
  return ids.flatMap((id) => items.filter((item) => item.id === id));
}
