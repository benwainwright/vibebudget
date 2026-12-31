import { type ReportKind, type IsoDate, NO_CATEGORY } from '@budget/core';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';

export interface ReportActivityFilter {
  kind: ReportKind;
  from: IsoDate;
  to: IsoDate;
  categoryIds: (string | null)[];
}

export type ForecastAhead = ({ months: string } | { from: IsoDate; to: IsoDate }) & { scenario?: string };

export const reportQueries = {
  forecast: (ahead: ForecastAhead) =>
    queryOptions({
      queryKey: ['reports', 'forecast', ahead] as const,
      queryFn: () => unwrap(client.reports.forecast.$get({ query: ahead })),
      staleTime: 0,
      placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2].scenario === ahead.scenario ? previous : undefined),
    }),
  scenarios: () => queryOptions({ queryKey: ['scenarios'], queryFn: () => unwrap(client.scenarios.$get()) }),
  scenarioBase: () =>
    queryOptions({ queryKey: ['scenario-base'], queryFn: () => unwrap(client.scenarios.base.$get()), staleTime: 0, gcTime: 0 }),
  spending: (from: IsoDate, to: IsoDate) =>
    queryOptions({
      queryKey: ['reports', 'spending', from, to],
      queryFn: () => unwrap(client.reports.spending.$get({ query: { from, to } })),
      staleTime: 0,
      placeholderData: keepPreviousData,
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
  balances: (from: IsoDate, to: IsoDate) =>
    queryOptions({
      queryKey: ['reports', 'balances', from, to],
      queryFn: () => unwrap(client.reports.balances.$get({ query: { from, to } })),
      staleTime: 0,
      placeholderData: keepPreviousData,
    }),
  payeeSpending: (from: IsoDate, to: IsoDate) =>
    queryOptions({
      queryKey: ['reports', 'payees', from, to],
      queryFn: () => unwrap(client.reports.payees.$get({ query: { from, to } })),
      staleTime: 0,
      placeholderData: keepPreviousData,
    }),
};
