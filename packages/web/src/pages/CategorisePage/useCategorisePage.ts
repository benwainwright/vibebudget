import { currentMonth } from '@budget/core';
import { useParams } from 'react-router';
import { useRoutePanel } from '#src/components/core/SlideIn/usePanelRoute.ts';
import { useBudget, useDashboard } from '#src/queries/use-queries.ts';
import { toCategorise } from './to-categorise.ts';

export function useCategorisePage() {
  const { key } = useParams();
  const dashboard = useDashboard();
  const budget = useBudget(currentMonth());
  const panel = useRoutePanel();
  const error = dashboard.error ?? budget.error;
  const ready =
    !error && dashboard.data && budget.data
      ? { dashboard: dashboard.data, budget: budget.data }
      : null;
  const list = ready ? toCategorise(ready.dashboard) : [];
  return {
    panel,
    error,
    ready,
    list,
    item: list.find((candidate) => candidate.key === key) ?? list[0],
  };
}
