import type { QueryClient } from '@tanstack/react-query';
import { queries } from './queries.ts';
import { addMonths, currentMonth } from '@budget/core';
import { presetRange, DEFAULT_PRESET } from '../lib/report-range.ts';

export const ROUTE_DATA: Record<string, (queryClient: QueryClient) => Promise<unknown>[]> = {
  '/': (queryClient) => [queryClient.prefetchQuery(queries.dashboard()), queryClient.prefetchQuery(queries.accounts())],
  '/budget': (queryClient) => [
    ...[-1, 0, 1].map((delta) => queryClient.prefetchQuery(queries.budget(addMonths(currentMonth(), delta)))),
    queryClient.prefetchQuery(queries.categories()),
  ],
  '/accounts': (queryClient) => [queryClient.prefetchQuery(queries.accounts()), queryClient.prefetchQuery(queries.bankStatus())],
  '/transactions': (queryClient) => [
    queryClient
      .fetchQuery(queries.accounts())
      .then((accounts) =>
        Promise.all(
          accounts
            .filter((account) => !account.closed && !account.hidden)
            .map((account) => queryClient.prefetchInfiniteQuery(queries.transactions({ accountId: account.id }))),
        ),
      )
      .catch(() => undefined),
    queryClient.prefetchQuery(queries.pending()),
    queryClient.prefetchQuery(queries.tags()),
    queryClient.prefetchQuery(queries.categories()),
    queryClient.prefetchQuery(queries.recurring()),
  ],
  '/settings/rules': (queryClient) => [queryClient.prefetchQuery(queries.rules()), queryClient.prefetchQuery(queries.categories())],
  '/settings/scheduled': (queryClient) => [queryClient.prefetchQuery(queries.recurring()), queryClient.prefetchQuery(queries.categories())],
  '/settings': (queryClient) => [queryClient.prefetchQuery(queries.me())],
  '/settings/pots': (queryClient) => [queryClient.prefetchQuery(queries.pots())],
  '/reports': (queryClient) => {
    const { from, to } = presetRange(DEFAULT_PRESET);
    return [queryClient.prefetchQuery(queries.spending(from, to)), queryClient.prefetchQuery(queries.categories())];
  },
  '/settings/payees': (queryClient) => [queryClient.prefetchQuery(queries.payees())],
  '/forecast': (queryClient) => [queryClient.prefetchQuery(queries.scenarios())],
  '/history': () => [],
};

export function prefetchEverything(queryClient: QueryClient) {
  return Promise.all(Object.values(ROUTE_DATA).flatMap((load) => load(queryClient)));
}
