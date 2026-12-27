import type { Transaction } from '@budget/core';
import { isAwaited } from '#src/lib/is-awaited.ts';
import { usePayees, usePending, useTransactions } from '#src/queries/use-queries.ts';
import type { useShownAccount } from './useShownAccount.ts';
import type { useTransactionSearch } from './useTransactionSearch.ts';

const NO_ROWS: Transaction[] = [];

export interface FetchedRowsInput {
  readonly shown: Pick<ReturnType<typeof useShownAccount>, 'accountId' | 'isReady'>;
  readonly list: Pick<ReturnType<typeof useTransactionSearch>, 'queryText' | 'sort' | 'order'>;
}

export function useFetchedRows({ shown, list }: FetchedRowsInput) {
  const { accountId, isReady } = shown;
  const { queryText, sort, order } = list;
  const pending = usePending(accountId);
  const payees = usePayees();
  const transactions = useTransactions({ accountId, query: queryText, sort, order }, isReady);
  if (transactions.isPending || isAwaited(pending) || isAwaited(payees)) {
    return { transactions, isLoading: true, rows: NO_ROWS, payments: [] };
  }
  const rows = transactions.data?.pages.flatMap((page) => page.items) ?? NO_ROWS;
  return { transactions, isLoading: false, rows, payments: pending.data ?? [] };
}
