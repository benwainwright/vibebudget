import { hasText, type HistoryShow, type HistoryCursor, readProperty } from '@budget/core';
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { type TransactionFilters, normalise, TRANSACTION_PAGE_SIZE, sortParameters, SEARCH_PARAMETER } from './transaction-filters.ts';
import { TRANSACTION_LISTS } from '#src/cache/transaction-lists.ts';
import { requestHistory } from './history-request.ts';

const hasRows = (list: { readonly pages: readonly { readonly items: readonly unknown[] }[] } | undefined) =>
  list?.pages.some((page) => page.items.length > 0) === true;

export const transactionQueries = {
  transactions: (filters: TransactionFilters) =>
    infiniteQueryOptions({
      queryKey: [...TRANSACTION_LISTS, normalise(filters)],
      queryFn: ({ pageParam }: { pageParam: string | null }) =>
        unwrap(
          client.transactions.$get({
            query: {
              limit: String(TRANSACTION_PAGE_SIZE),
              ...(hasText(pageParam) && { cursor: pageParam }),
              ...(hasText(filters.accountId) && { accountId: filters.accountId }),
              ...(hasText(filters.query) && { [SEARCH_PARAMETER]: filters.query }),
              ...sortParameters(filters),
            },
          }),
        ),
      initialPageParam: null,
      getNextPageParam: (last) => last.nextCursor,
      placeholderData: (previous, previousQuery) =>
        readProperty(previousQuery?.queryKey[2], 'accountId') === filters.accountId && hasRows(previous) ? previous : undefined,
    }),
  awaiting: () => queryOptions({ queryKey: ['awaiting'], queryFn: () => unwrap(client.transactions.awaiting.$get()), staleTime: 0 }),
  pairOptions: (id: string) =>
    queryOptions({
      queryKey: ['awaiting', 'options', id],
      queryFn: () => unwrap(client.transactions[':id']['pair-options'].$get({ param: { id } })),
      staleTime: 0,
    }),
  categoryExplanation: (id: string) =>
    queryOptions({
      queryKey: ['category-explanation', id],
      queryFn: () => unwrap(client.transactions[':id']['category-explanation'].$get({ param: { id } })),
      staleTime: 0,
    }),
  tags: () => queryOptions({ queryKey: ['tags'], queryFn: () => unwrap(client.tags.$get()) }),
  payees: () => queryOptions({ queryKey: ['payees'], queryFn: () => unwrap(client.payees.$get()), staleTime: 0 }),
  similarPayees: () =>
    queryOptions({
      queryKey: ['payees', 'similar'],
      queryFn: () => unwrap(client.payees.similar.$get()),
      staleTime: 0,
      refetchOnWindowFocus: false,
    }),
  rules: () => queryOptions({ queryKey: ['rules'], queryFn: () => unwrap(client.rules.$get()) }),
  history: (show: HistoryShow) =>
    infiniteQueryOptions({
      queryKey: ['history', show],
      queryFn: ({ pageParam }: { pageParam: HistoryCursor | null }) => requestHistory({ show, ...pageParam }),
      initialPageParam: null,
      getNextPageParam: (last) => last.next,
      staleTime: 0,
      placeholderData: keepPreviousData,
    }),
};
