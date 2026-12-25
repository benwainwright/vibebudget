import type { Transaction } from '@budget/core';
import { usePending, useTransactions } from '../../queries/use-queries.ts';
import { pendingRows } from './pending-rows.ts';
import { useOpenDays } from './useOpenDays.ts';
import type { useShownAccount } from './useShownAccount.ts';
import { useShownEntries } from './useShownEntries.ts';
import type { useTransactionNames } from './useTransactionNames.ts';
import type { useTransactionSearch } from './useTransactionSearch.ts';

interface TransactionListInput {
  readonly shown: ReturnType<typeof useShownAccount>;
  readonly list: ReturnType<typeof useTransactionSearch>;
  readonly known: ReturnType<typeof useTransactionNames>;
}

const NO_ROWS: Transaction[] = [];

export function useTransactionList({ shown, list, known }: TransactionListInput) {
  const { accountId, account, isReady } = shown;
  const { queryText, sort, order } = list;
  const pending = usePending(accountId);
  const transactions = useTransactions({ accountId, query: queryText, sort, order }, isReady);
  const rows = transactions.data?.pages.flatMap((page) => page.items) ?? NO_ROWS;
  const { showMore, isMoreDrawable, ...entries } = useShownEntries({ rows, sort, queryText });
  const isNewestFirst = sort === 'date' && order === 'desc';
  const payments = isNewestFirst ? (pending.data ?? []) : [];
  const drawMore = () => {
    if (isMoreDrawable) {
      showMore();
    } else {
      void transactions.fetchNextPage();
    }
  };
  return {
    ...entries,
    ...useOpenDays(),
    transactions,
    rows,
    pendingRows: pendingRows({ payments, settled: account?.balance, queryText, names: known.names }),
    hasMore: isMoreDrawable || transactions.hasNextPage,
    drawMore,
  };
}
