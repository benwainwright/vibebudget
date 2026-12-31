import { getCurrentMonth } from '@budget/core';
import { usePanelCategory } from '#src/budget/usePanelCategory.ts';
import { useRoutePanel } from '#src/components/core/SlideIn/usePanelRoute.ts';
import { useDashboard } from '#src/queries/use-queries.ts';

export function useCoverPage() {
  const { month, budget, error, group, line } = usePanelCategory();
  const dashboard = useDashboard();
  const panel = useRoutePanel();
  const isNow = month === getCurrentMonth();
  const isLoading = !budget || (isNow && dashboard.isPending);
  const found = !error && !isLoading && group && line ? { month, budget, group, line, isNow } : null;
  return { panel, error, isLoading, found, known: isNow ? dashboard.data : undefined };
}
