import { getCurrentMonth } from '@budget/core';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { isAwaited } from '#src/lib/is-awaited.ts';
import { useBudget, useDashboard } from '#src/queries/use-queries.ts';

export function useBudgetSummary(categories: readonly string[]) {
  const budget = useBudget(getCurrentMonth());
  const dashboard = useDashboard();
  const known = new Map(budget.data?.groups.flatMap((group) => group.categories).map((line) => [line.id, line]));
  return {
    error: findLoadError(budget),
    isLoading: !budget.data || isAwaited(dashboard),
    lines: categories.map((id) => known.get(id)).filter((line) => line !== undefined),
    paces: new Map(dashboard.data?.paces?.map((pace) => [pace.categoryId, pace])),
  };
}
