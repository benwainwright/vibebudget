import { sendOnce } from '#src/offline/sent-once.ts';
import { DASHBOARD_SECTIONS, type DashboardLayout } from '@budget/core';
import { useState } from 'react';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { useDashboardLayout } from '#src/queries/use-queries.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { useArrangedOrder } from './DashboardSections/useArrangedOrder.ts';

const LAYOUT_KEY = ['dashboard-layout'];

const DEFAULT_LAYOUT: DashboardLayout = { order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] };

export function useDashboardPage() {
  const { data, isLoadingError } = useDashboardLayout();
  const [customising, setCustomising] = useState(false);
  const save = useOptimistic({
    mutationFn: (next: DashboardLayout) => unwrap(client.settings.dashboard.$put({ json: next }, sendOnce())),
    kept: () => ({ label: 'Rearrange the home page' }),
    scope: 'dashboard-layout',
    affects: [LAYOUT_KEY],
    update: (queryClient, next) => queryClient.setQueryData(LAYOUT_KEY, next),
  });
  const layout = data ?? DEFAULT_LAYOUT;
  return {
    layout,
    shownOrder: useArrangedOrder(layout.order),
    chosen: data?.categories,
    hasFailed: isLoadingError,
    customising,
    saving: save,
    startCustomising: () => {
      setCustomising(true);
    },
    stopCustomising: () => {
      setCustomising(false);
    },
    saveLayout: (next: DashboardLayout) => {
      save.mutate(next);
    },
  };
}
