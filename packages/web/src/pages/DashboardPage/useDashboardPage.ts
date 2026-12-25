import { DASHBOARD_SECTIONS, type DashboardLayout } from '@budget/core';
import { useState } from 'react';
import { client } from '../../api/client.ts';
import { unwrap } from '../../api/unwrap.ts';
import { useDashboard, useDashboardLayout } from '../../queries/use-queries.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';

const LAYOUT_KEY = ['dashboard-layout'];

const DEFAULT_LAYOUT: DashboardLayout = { order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] };

export function useDashboardPage() {
  const { error } = useDashboard();
  const layout = useDashboardLayout().data ?? DEFAULT_LAYOUT;
  const [customising, setCustomising] = useState(false);
  const save = useOptimistic({
    mutationFn: (next: DashboardLayout) => unwrap(client.settings.dashboard.$put({ json: next })),
    scope: 'dashboard-layout',
    affects: [LAYOUT_KEY],
    update: (queryClient, next) => queryClient.setQueryData(LAYOUT_KEY, next),
  });
  return {
    error,
    layout,
    customising,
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
