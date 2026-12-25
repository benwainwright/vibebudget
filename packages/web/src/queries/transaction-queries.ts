import { hasText, type HistoryShow, type HistoryCursor } from '@budget/core';
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { type TransactionFilters, normalise, TRANSACTION_PAGE_SIZE, sortParameters, SEARCH_PARAMETER } from './transaction-filters.ts';
import { TRANSACTION_LISTS } from '#src/cache/transaction-lists.ts';
import { historyRequest } from './history-request.ts';

const hasRows = (list: { readonly pages: readonly { readonly items: readonly unknown[] }[] } | undefined) =>
  list?.pages.some((page) => page.items.length > 0) === true;

export const transactionQueries = {
  transactions: (filters: TransactionFilters) =>
    infiniteQueryOptions({
      queryKey: [...TRANSACTION_LISTS, normalise(filters)],
      queryFn: ({ pageParam }) =>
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
      initialPageParam: null as string | null,
      getNextPageParam: (last) => last.nextCursor,
      placeholderData: (previous, previousQuery) =>
        (previousQuery?.queryKey[2] as TransactionFilters | undefined)?.accountId === filters.accountId && hasRows(previous)
          ? previous
          : undefined,
    }),
  pending: (accountId?: string) =>
    queryOptions({
      queryKey: ['pending', accountId ?? 'all'],
      queryFn: () => unwrap(client.pending.$get({ query: hasText(accountId) ? { accountId } : {} })),
    }),
  awaiting: () => queryOptions({ queryKey: ['awaiting'], queryFn: () => unwrap(client.transactions.awaiting.$get()), staleTime: 0 }),
  pairOptions: (id: string) =>
    queryOptions({
      queryKey: ['awaiting', 'options', id],
      queryFn: () => unwrap(client.transactions[':id']['pair-options'].$get({ param: { id } })),
      staleTime: 0,
    }),
  pendingPairOptions: (id: string) =>
    queryOptions({
      queryKey: ['awaiting', 'pending-options', id],
      queryFn: () => unwrap(client.transactions[':id']['pending-options'].$get({ param: { id } })),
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
      queryFn: ({ pageParam }) => historyRequest({ show, ...pageParam }),
      initialPageParam: null as HistoryCursor | null,
      getNextPageParam: (last) => last.next,
      staleTime: 0,
      placeholderData: keepPreviousData,
    }),
};
