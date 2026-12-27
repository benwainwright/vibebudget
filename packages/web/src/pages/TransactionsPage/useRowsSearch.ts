import { useLastSettled } from '#src/components/core/Outdated/useLastSettled.ts';
import type { useTransactionSearch } from './useTransactionSearch.ts';

type Search = Pick<ReturnType<typeof useTransactionSearch>, 'queryText' | 'sort' | 'order'>;

export function useRowsSearch({ queryText, sort, order }: Search, isSettled: boolean): Search {
  return {
    queryText: useLastSettled(queryText, isSettled),
    sort: useLastSettled(sort, isSettled),
    order: useLastSettled(order, isSettled),
  };
}
