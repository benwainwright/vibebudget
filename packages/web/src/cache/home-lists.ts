import type { QueryClient } from '@tanstack/react-query';
import { type ExpectedPayment, compareSoonestFirst, type Dashboard, type Transaction } from '@budget/core';

export const UPCOMING_LISTS = ['recurring', 'upcoming'] as const;

export function updateUpcoming(queryClient: QueryClient, change: (payment: ExpectedPayment) => ExpectedPayment | null) {
  const listChanged = (list: ExpectedPayment[]) => list.flatMap((payment) => change(payment) ?? []).toSorted(compareSoonestFirst);
  queryClient.setQueryData<Dashboard>(
    ['dashboard'],
    (dashboard) => dashboard && { ...dashboard, upcoming: listChanged(dashboard.upcoming) },
  );
  queryClient.setQueriesData<ExpectedPayment[]>({ queryKey: UPCOMING_LISTS }, (list) => list && listChanged(list));
}

export function updateRecent(queryClient: QueryClient, change: (item: Transaction) => Transaction | null) {
  queryClient.setQueryData<Dashboard>(
    ['dashboard'],
    (dashboard) => dashboard && { ...dashboard, recent: dashboard.recent.flatMap((item) => change(item) ?? []) },
  );
}
