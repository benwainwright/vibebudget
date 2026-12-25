import { type ReportKind, type IsoDate, type Month, NO_CATEGORY, type HistoryShow, type HistoryCursor } from '@budget/core';
import { queryOptions, infiniteQueryOptions } from '@tanstack/react-query';
import { unwrap } from '../api/unwrap.ts';
import { client } from '../api/client.ts';
import type { UpcomingRange } from '../lib/upcoming-range.ts';
import { UPCOMING_LISTS } from '../cache/home-lists.ts';
import { lastPots, keepPots, POTS_CACHE } from './last-pots.ts';
import { type TransactionFilters, normalise, TRANSACTION_PAGE_SIZE, sortParameters, SEARCH_PARAMETER } from './transaction-filters.ts';
import { TRANSACTION_LISTS } from '../cache/transaction-lists.ts';
import { historyRequest } from './history-request.ts';

export interface ReportActivityFilter {
  kind: ReportKind;
  from: IsoDate;
  to: IsoDate;
  categoryIds: (string | null)[];
}

export type ForecastAhead = ({ months: string } | { from: IsoDate; to: IsoDate }) & { scenario?: string };

export const queries = {
  accounts: () => queryOptions({ queryKey: ['accounts'], queryFn: () => unwrap(client.accounts.$get()) }),
  categories: () => queryOptions({ queryKey: ['categories'], queryFn: () => unwrap(client.categories.$get()) }),
  budget: (month: Month) =>
    queryOptions({ queryKey: ['budget', month], queryFn: () => unwrap(client.budget[':month'].$get({ param: { month } })) }),
  categoryActivity: (month: Month, id: string) =>
    queryOptions({
      queryKey: ['transactions', 'category-activity', month, id],
      queryFn: () => unwrap(client.budget[':month'].categories[':id'].activity.$get({ param: { month, id } })),
      staleTime: 0,
    }),
  me: () => queryOptions({ queryKey: ['me'], queryFn: () => unwrap(client.me.$get()) }),
  users: () => queryOptions({ queryKey: ['users'], queryFn: () => unwrap(client.users.$get()) }),
  bankStatus: () => queryOptions({ queryKey: ['bank-status'], queryFn: () => unwrap(client.bank.status.$get()) }),
  webhooks: () => queryOptions({ queryKey: ['webhooks'], queryFn: () => unwrap(client.bank.webhooks.$get()) }),
  rules: () => queryOptions({ queryKey: ['rules'], queryFn: () => unwrap(client.rules.$get()) }),
  recurring: () => queryOptions({ queryKey: ['recurring'], queryFn: () => unwrap(client.recurring.$get()) }),
  upcoming: ({ from, to }: UpcomingRange) =>
    queryOptions({
      queryKey: [...UPCOMING_LISTS, from, to],
      queryFn: () => unwrap(client.recurring.upcoming.$get({ query: { from, to } })),
      staleTime: 0,
    }),
  scheduleSuggestions: (scope: 'recent' | 'all') =>
    queryOptions({
      queryKey: ['recurring', 'suggestions', scope],
      queryFn: () => unwrap(client.recurring.suggestions.$get({ query: { scope } })),
      staleTime: 0,
    }),
  pots: () =>
    queryOptions({
      queryKey: ['pots'],
      queryFn: async ({ client: cache }) => {
        const next = await unwrap(client.pots.$get());
        const previous = lastPots(cache, ['pots']) as typeof next | undefined;
        const vanished = next.pots.length === 0 && previous?.pots.length && previous.settings.accountId === next.settings.accountId;
        if (vanished) return { ...next, pots: previous.pots, plan: next.error ? next.plan : previous.plan };
        if (next.pots.length > 0) keepPots(['pots'], next);
        return next;
      },
      ...POTS_CACHE,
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
  dashboard: () =>
    queryOptions({
      queryKey: ['dashboard'],
      queryFn: () => unwrap(client.dashboard.$get()),
      staleTime: 0,
    }),
  pending: (accountId?: string) =>
    queryOptions({
      queryKey: ['pending', accountId ?? 'all'],
      queryFn: () => unwrap(client.pending.$get({ query: accountId ? { accountId } : {} })),
    }),
  potList: () =>
    queryOptions({
      queryKey: ['pots', 'all'],
      queryFn: async ({ client: cache }) => {
        const next = await unwrap(client.pots.all.$get());
        const previous = lastPots(cache, ['pots', 'all']) as typeof next | undefined;
        const accounts = next.accounts.map((group) => {
          const before = previous?.accounts.find((candidate) => candidate.accountId === group.accountId);
          return group.pots.length === 0 && before?.pots.length ? { ...group, pots: before.pots } : group;
        });
        const list = { ...next, accounts };
        keepPots(['pots', 'all'], list);
        return list;
      },
      ...POTS_CACHE,
    }),
  dashboardLayout: () => queryOptions({ queryKey: ['dashboard-layout'], queryFn: () => unwrap(client.settings.dashboard.$get()) }),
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
  overdueOptions: (id: string, date: IsoDate) =>
    queryOptions({
      queryKey: ['recurring', 'overdue-options', id, date],
      queryFn: () => unwrap(client.recurring[':id'].payments[':date'].options.$get({ param: { id, date } })),
      staleTime: 0,
    }),
  pendingPairOptions: (id: string) =>
    queryOptions({
      queryKey: ['awaiting', 'pending-options', id],
      queryFn: () => unwrap(client.transactions[':id']['pending-options'].$get({ param: { id } })),
      staleTime: 0,
    }),
  forecast: (ahead: ForecastAhead) =>
    queryOptions({
      queryKey: ['reports', 'forecast', ahead],
      queryFn: () => unwrap(client.reports.forecast.$get({ query: ahead })),
      staleTime: 0,
    }),
  scenarios: () => queryOptions({ queryKey: ['scenarios'], queryFn: () => unwrap(client.scenarios.$get()) }),
  scenarioBase: () =>
    queryOptions({ queryKey: ['scenario-base'], queryFn: () => unwrap(client.scenarios.base.$get()), staleTime: 0, gcTime: 0 }),
  spending: (from: IsoDate, to: IsoDate) =>
    queryOptions({
      queryKey: ['reports', 'spending', from, to],
      queryFn: () => unwrap(client.reports.spending.$get({ query: { from, to } })),
      staleTime: 0,
    }),
  reportActivity: ({ from, to, kind, categoryIds }: ReportActivityFilter) =>
    queryOptions({
      queryKey: ['reports', 'activity', kind, from, to, categoryIds],
      queryFn: () =>
        unwrap(
          client.reports.spending.activity.$get({
            query: { from, to, kind, categories: categoryIds.map((id) => id ?? NO_CATEGORY).join(',') },
          }),
        ),
      staleTime: 0,
    }),
  payeeSpending: (from: IsoDate, to: IsoDate) =>
    queryOptions({
      queryKey: ['reports', 'payees', from, to],
      queryFn: () => unwrap(client.reports.payees.$get({ query: { from, to } })),
      staleTime: 0,
    }),
  transactions: (filters: TransactionFilters) =>
    infiniteQueryOptions({
      queryKey: [...TRANSACTION_LISTS, normalise(filters)],
      queryFn: ({ pageParam }) =>
        unwrap(
          client.transactions.$get({
            query: {
              limit: String(TRANSACTION_PAGE_SIZE),
              ...(pageParam && { cursor: pageParam }),
              ...(filters.accountId && { accountId: filters.accountId }),
              ...(filters.query && { [SEARCH_PARAMETER]: filters.query }),
              ...sortParameters(filters),
            },
          }),
        ),
      initialPageParam: null as string | null,
      getNextPageParam: (last) => last.nextCursor,
    }),
  history: (show: HistoryShow) =>
    infiniteQueryOptions({
      queryKey: ['history', show],
      queryFn: ({ pageParam }) => historyRequest({ show, ...pageParam }),
      initialPageParam: null as HistoryCursor | null,
      getNextPageParam: (last) => last.next,
      staleTime: 0,
    }),
};
