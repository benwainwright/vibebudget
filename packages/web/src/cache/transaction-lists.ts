import { type Transaction, propertyOf } from '@budget/core';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';

export const TRANSACTION_LISTS = ['transactions', 'list'] as const;

interface TransactionPage {
  items: Transaction[];
  nextCursor: string | null;
}

type TransactionPages = InfiniteData<TransactionPage, string | null>;

function isListedWith(transaction: Transaction, accountId: unknown): boolean {
  return accountId === undefined || transaction.accountId === accountId;
}

function eachTransactionList(queryClient: QueryClient, change: (pages: TransactionPages, accountId: unknown) => TransactionPages) {
  const lists = queryClient.getQueriesData<TransactionPages>({ queryKey: TRANSACTION_LISTS });
  for (const [queryKey, data] of lists) {
    if (data) {
      queryClient.setQueryData(queryKey, change(data, propertyOf(queryKey[2], 'accountId')));
    }
  }
}

export function updateTransactions(queryClient: QueryClient, change: (transaction: Transaction) => Transaction | null) {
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
