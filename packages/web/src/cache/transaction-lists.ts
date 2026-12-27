import { type Transaction, propertyOf } from '@budget/core';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { isSearch } from '#src/queries/transaction-filters.ts';

export const TRANSACTION_LISTS = ['transactions', 'list'] as const;

interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}

type TransactionPages = InfiniteData<TransactionPage, string | null>;

function isListedWith(transaction: Transaction, accountId: unknown): boolean {
  return accountId === undefined || transaction.accountId === accountId;
}

function eachTransactionList(
  queryClient: QueryClient,
  change: (pages: TransactionPages, accountId: unknown) => TransactionPages,
) {
  const lists = queryClient.getQueriesData<TransactionPages>({ queryKey: TRANSACTION_LISTS });
  for (const [queryKey, data] of lists) {
    if (data) {
      queryClient.setQueryData(queryKey, change(data, propertyOf(queryKey[2], 'accountId')));
    }
  }
}

export function updateTransactions(
  queryClient: QueryClient,
  change: (transaction: Transaction) => Transaction | null,
) {
  eachTransactionList(queryClient, (data, accountId) => ({
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.flatMap((transaction) => {
        const next = change(transaction);
        return next && isListedWith(next, accountId) ? [next] : [];
      }),
    })),
  }));
}

export function findTransaction(queryClient: QueryClient, id: string): Transaction | undefined {
  const lists = queryClient.getQueriesData<TransactionPages>({ queryKey: TRANSACTION_LISTS });
  return lists
    .flatMap(([, data]) => data?.pages.flatMap((page) => page.items) ?? [])
    .find((transaction) => transaction.id === id);
}

const newestFirst = (first: Transaction, second: Transaction) =>
  second.date.localeCompare(first.date);

export function addTransaction(queryClient: QueryClient, added: Transaction) {
  const lists = queryClient.getQueriesData<TransactionPages>({ queryKey: TRANSACTION_LISTS });
  for (const [queryKey, data] of lists) {
    if (!data || isSearch(queryKey) || !isListedWith(added, propertyOf(queryKey[2], 'accountId'))) {
      continue;
    }
    const pages = data.pages.map((page, index) =>
      index === 0 ? { ...page, items: [added, ...page.items].toSorted(newestFirst) } : page,
    );
    queryClient.setQueryData(queryKey, { ...data, pages });
  }
}
