import type { IsoDate } from '@budget/core';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import type { UpcomingRange } from '#src/lib/upcoming-range.ts';
import { UPCOMING_LISTS } from '#src/cache/home-lists.ts';

export const scheduleQueries = {
  recurring: () =>
    queryOptions({ queryKey: ['recurring'], queryFn: () => unwrap(client.recurring.$get()) }),
  upcoming: ({ from, to }: UpcomingRange) =>
    queryOptions({
      queryKey: [...UPCOMING_LISTS, from, to],
      queryFn: () => unwrap(client.recurring.upcoming.$get({ query: { from, to } })),
      staleTime: 0,
      placeholderData: keepPreviousData,
    }),
  scheduleSuggestions: (scope: 'recent' | 'all') =>
    queryOptions({
      queryKey: ['recurring', 'suggestions', scope],
      queryFn: () => unwrap(client.recurring.suggestions.$get({ query: { scope } })),
      staleTime: 0,
    }),
  overdueOptions: (id: string, date: IsoDate) =>
    queryOptions({
      queryKey: ['recurring', 'overdue-options', id, date],
      queryFn: () =>
        unwrap(client.recurring[':id'].payments[':date'].options.$get({ param: { id, date } })),
      staleTime: 0,
    }),
};
