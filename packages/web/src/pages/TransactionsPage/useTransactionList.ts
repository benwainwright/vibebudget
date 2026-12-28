import { hasText } from '@budget/core';
import type { AccountScope } from '#src/lib/account-scope.ts';
import { useFetchedRows } from './useFetchedRows.ts';
import { useOpenDays } from './useOpenDays.ts';
import type { useShownAccount } from './useShownAccount.ts';
import { useRowsSearch } from './useRowsSearch.ts';
import { useShownEntries } from './useShownEntries.ts';
import type { useTransactionSearch } from './useTransactionSearch.ts';

interface TransactionListInput {
  readonly shown: ReturnType<typeof useShownAccount>;
  readonly list: ReturnType<typeof useTransactionSearch>;
}

const withoutAccount = (list: TransactionListInput['list'], { isWhole }: AccountScope) => ({
  ...list,
  queryText: isWhole ? '' : list.queryText,
});

export function useTransactionList({ shown, list }: TransactionListInput) {
  const wanted = withoutAccount(list, shown.scope);
  const { transactions, isLoading, rows } = useFetchedRows({ shown, list: wanted });
  const isOutdated = transactions.isPlaceholderData;
  const drawn = useRowsSearch(wanted, !isOutdated);
  const { showMore, isMoreDrawable, ...entries } = useShownEntries({ rows, ...drawn });
  const fetchMore = () => {
    void transactions.fetchNextPage();
  };
  return {
    ...entries,
    ...useOpenDays(),
    transactions,
    isLoading,
    rows,
    rowsSort: drawn.sort,
    rowsQuery: drawn.queryText,
    isSearching: hasText(wanted.queryText),
    isOutdated,
    hasMore: !isLoading && (isMoreDrawable || transactions.hasNextPage),
    drawMore: isMoreDrawable ? showMore : fetchMore,
  };
}
