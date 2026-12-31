import { getCurrentMonth } from '@budget/core';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { useBudget } from '#src/queries/use-queries.ts';

export function useBudgetSummary(categories: readonly string[]) {
  const budget = useBudget(getCurrentMonth());
  const known = new Map(budget.data?.groups.flatMap((group) => group.categories).map((line) => [line.id, line]));
  return {
    error: findLoadError(budget),
    isLoading: !budget.data,
    lines: categories.map((id) => known.get(id)).filter((line) => line !== undefined),
  };
}
