import type { QueryClient } from '@tanstack/react-query';
import { type ExpectedPayment, soonestFirst, type Dashboard, type Transaction } from '@budget/core';

export const UPCOMING_LISTS = ['recurring', 'upcoming'] as const;

export function updateUpcoming(queryClient: QueryClient, change: (payment: ExpectedPayment) => ExpectedPayment | null) {
  const changed = (list: ExpectedPayment[]) => list.flatMap((payment) => change(payment) ?? []).toSorted(soonestFirst);
  queryClient.setQueryData<Dashboard>(['dashboard'], (dashboard) => dashboard && { ...dashboard, upcoming: changed(dashboard.upcoming) });
  queryClient.setQueriesData<ExpectedPayment[]>({ queryKey: UPCOMING_LISTS }, (list) => list && changed(list));
}

export function updateRecent(queryClient: QueryClient, change: (item: Transaction) => Transaction | null) {
  queryClient.setQueryData<Dashboard>(
    ['dashboard'],
    (dashboard) => dashboard && { ...dashboard, recent: dashboard.recent.flatMap((item) => change(item) ?? []) },
  );
}
