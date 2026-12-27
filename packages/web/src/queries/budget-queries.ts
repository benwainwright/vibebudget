import type { Month } from '@budget/core';
import { queryOptions } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { keepLayout, lastLayout } from './last-layout.ts';
import { client } from '#src/api/client.ts';

export const budgetQueries = {
  categories: () =>
    queryOptions({ queryKey: ['categories'], queryFn: () => unwrap(client.categories.$get()) }),
  budget: (month: Month) =>
    queryOptions({
      queryKey: ['budget', month],
      queryFn: () => unwrap(client.budget[':month'].$get({ param: { month } })),
    }),
  categoryActivity: (month: Month, id: string) =>
    queryOptions({
      queryKey: ['transactions', 'category-activity', month, id],
      queryFn: () =>
        unwrap(client.budget[':month'].categories[':id'].activity.$get({ param: { month, id } })),
      staleTime: 0,
    }),
  dashboard: () =>
    queryOptions({
      queryKey: ['dashboard'],
      queryFn: () => unwrap(client.dashboard.$get()),
      staleTime: 0,
    }),
  dashboardLayout: () =>
    queryOptions({
      queryKey: ['dashboard-layout'],
      queryFn: async () => keepLayout(await unwrap(client.settings.dashboard.$get())),
      placeholderData: lastLayout,
    }),
};
