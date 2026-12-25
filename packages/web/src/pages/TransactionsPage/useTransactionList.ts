import type { Transaction } from '@budget/core';
import { usePending, useTransactions } from '#src/queries/use-queries.ts';
import { pendingRows } from './pending-rows.ts';
import { useOpenDays } from './useOpenDays.ts';
import type { useShownAccount } from './useShownAccount.ts';
import { useRowsSearch } from './useRowsSearch.ts';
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
  const isOutdated = transactions.isPlaceholderData;
  const drawn = useRowsSearch(list, !isOutdated);
  const { showMore, isMoreDrawable, ...entries } = useShownEntries({ rows, ...drawn });
  const isNewestFirst = drawn.sort === 'date' && drawn.order === 'desc';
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
    rowsSort: drawn.sort,
    isOutdated,
    pendingRows: pendingRows({ payments, settled: account?.balance, queryText: drawn.queryText, names: known.names }),
    hasMore: isMoreDrawable || transactions.hasNextPage,
    drawMore,
  };
}
