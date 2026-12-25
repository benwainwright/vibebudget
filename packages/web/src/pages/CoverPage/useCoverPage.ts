import { currentMonth } from '@budget/core';
import { usePanelCategory } from '../../budget/usePanelCategory.ts';
import { useRoutePanel } from '../../components/SlideIn/usePanelRoute.ts';
import { useDashboard } from '../../queries/use-queries.ts';

export function useCoverPage() {
  const { month, fromBudget, budget, error, group, line } = usePanelCategory();
  const dashboard = useDashboard();
  const panel = useRoutePanel();
  const isNow = month === currentMonth();
  const isLoading = !budget || (isNow && dashboard.isPending);
  const found = !error && !isLoading && group && line ? { month, budget, group, line, isNow } : null;
  return { panel, error, fromBudget, isLoading, found, known: isNow ? dashboard.data : undefined };
}
