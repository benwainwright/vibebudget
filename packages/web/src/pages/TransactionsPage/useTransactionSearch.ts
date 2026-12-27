import type { TransactionSort } from '@budget/core';
import { useSearchParams } from 'react-router';
import {
  listOrder,
  orderedBy,
} from '#src/components/domain/transactions/TransactionTable/list-order.ts';
import { SEARCH_PARAMETER } from '#src/queries/transaction-filters.ts';

function withQuery(parameters: URLSearchParams, query: string) {
  const next = new URLSearchParams(parameters);
  if (query) {
    next.set(SEARCH_PARAMETER, query);
  } else {
    next.delete(SEARCH_PARAMETER);
  }
  return next;
}

export function useTransactionSearch() {
  const [parameters, setParameters] = useSearchParams();
  const queryText = parameters.get(SEARCH_PARAMETER) ?? '';
  const { sort, order } = listOrder({
    query: queryText,
    sortParam: parameters.get('sort'),
    orderParam: parameters.get('order'),
  });
  const search = (query: string, shouldReplace = false) => {
    setParameters(withQuery(parameters, query), { replace: shouldReplace });
  };
  const sortBy = (column: TransactionSort) => {
    const next = withQuery(
      parameters,
      orderedBy({ query: queryText, column, current: { sort, order } }),
    );
    next.delete('sort');
    next.delete('order');
    setParameters(next);
  };
  return { queryText, sort, order, search, sortBy };
}
