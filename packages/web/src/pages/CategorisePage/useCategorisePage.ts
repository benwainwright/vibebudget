import { getCurrentMonth } from '@budget/core';
import { useParams } from 'react-router';
import { useRoutePanel } from '#src/components/core/SlideIn/usePanelRoute.ts';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { useBudget, useDashboard } from '#src/queries/use-queries.ts';
import { toCategorise } from './to-categorise.ts';

export function useCategorisePage() {
  const { key } = useParams();
  const dashboard = useDashboard();
  const budget = useBudget(getCurrentMonth());
  const panel = useRoutePanel();
  const error = findLoadError(dashboard, budget);
  const ready = dashboard.data && budget.data ? { dashboard: dashboard.data, budget: budget.data } : null;
  const list = ready ? toCategorise(ready.dashboard) : [];
  return { panel, error, ready, list, item: list.find((candidate) => candidate.key === key) ?? list[0] };
}
