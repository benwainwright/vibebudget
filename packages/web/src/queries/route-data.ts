import { getCurrentMonth, findValueIfKnown } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { runQuietly } from '#src/lib/quietly.ts';
import { DEFAULT_FORECAST } from '#src/lib/forecast-range.ts';
import { DEFAULT_PRESET, buildPresetRange } from '#src/lib/report-range.ts';
import { buildUpcomingRange } from '#src/lib/upcoming-range.ts';
import { fetchMonthsNear } from './months-near.ts';
import { queries } from './queries.ts';

async function fetchAccountTransactions(queryClient: QueryClient) {
  const accounts = await queryClient.query(queries.accounts());
  const shown = accounts.filter((account) => !account.closed && !account.hidden);
  await Promise.all(shown.map(({ id }) => runQuietly(queryClient.infiniteQuery(queries.transactions({ accountId: id })))));
}

const ROUTE_DATA: Record<string, (queryClient: QueryClient) => Promise<unknown>[]> = {
  '/': (queryClient) => [queryClient.query(queries.dashboard()), queryClient.query(queries.accounts())],
  '/budget': (queryClient) => [
    queryClient.query(queries.budget(getCurrentMonth())),
    fetchMonthsNear(queryClient, getCurrentMonth()),
    queryClient.query(queries.categories()),
  ],
  '/settings/accounts': (queryClient) => [
    queryClient.query(queries.accounts()),
    queryClient.query(queries.bankStatus()),
    queryClient.query(queries.me()),
  ],
  '/transactions': (queryClient) => [
    fetchAccountTransactions(queryClient),
    queryClient.query(queries.tags()),
    queryClient.query(queries.payees()),
    queryClient.query(queries.categories()),
    queryClient.query(queries.recurring()),
  ],
  '/settings/rules': (queryClient) => [queryClient.query(queries.rules()), queryClient.query(queries.categories())],
  '/settings/scheduled': (queryClient) => [queryClient.query(queries.recurring()), queryClient.query(queries.categories())],
  '/scheduled/coming-up': (queryClient) => {
    const range = buildUpcomingRange(new URLSearchParams());
    return [queryClient.query(queries.upcoming(range))];
  },
  '/review': (queryClient) => [queryClient.query(queries.review())],
  '/history': (queryClient) => [queryClient.infiniteQuery(queries.history('all'))],
  '/settings': (queryClient) => [queryClient.query(queries.me())],
  '/settings/auto-budget': (queryClient) => [queryClient.query(queries.pots())],
  '/settings/notifications': (queryClient) => [queryClient.query(queries.notificationSettings())],
  '/settings/pots': (queryClient) => [queryClient.query(queries.pots())],
  '/reports': (queryClient) => {
    const { from, to } = buildPresetRange(DEFAULT_PRESET);
    return [queryClient.query(queries.spending(from, to)), queryClient.query(queries.categories())];
  },
  '/settings/payees': (queryClient) => [queryClient.query(queries.payees())],
  '/forecast': (queryClient) => [queryClient.query(queries.scenarios()), queryClient.query(queries.forecast({ months: DEFAULT_FORECAST }))],
};

export const prefetchPage = (queryClient: QueryClient, path: string) =>
  Promise.all((findValueIfKnown(ROUTE_DATA, path)?.(queryClient) ?? []).map((work) => runQuietly(work)));

export const prefetchEverything = (queryClient: QueryClient) =>
  Promise.all(Object.keys(ROUTE_DATA).map((path) => prefetchPage(queryClient, path)));
