import { hasText, type Transaction } from '@budget/core';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import type { TransactionFilters } from '#src/queries/transaction-filters.ts';

export const TRANSACTION_LISTS = ['transactions', 'list'] as const;

interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}

type TransactionPages = InfiniteData<TransactionPage, string | null>;

function isListedWith(transaction: Transaction, filters: TransactionFilters): boolean {
  return !hasText(filters.accountId) || transaction.accountId === filters.accountId;
}

function eachTransactionList(queryClient: QueryClient, change: (pages: TransactionPages, filters: TransactionFilters) => TransactionPages) {
  const lists = queryClient.getQueriesData<TransactionPages>({ queryKey: TRANSACTION_LISTS });
  for (const [queryKey, data] of lists) {
    if (data) {
      queryClient.setQueryData(queryKey, change(data, queryKey[2] as TransactionFilters));
    }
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
