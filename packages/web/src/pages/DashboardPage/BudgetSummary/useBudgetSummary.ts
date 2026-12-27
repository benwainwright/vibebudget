import { currentMonth } from '@budget/core';
import { useBudget } from '#src/queries/use-queries.ts';

export function useBudgetSummary(categories: readonly string[]) {
  const { data, error } = useBudget(currentMonth());
  const known = new Map(
    data?.groups.flatMap((group) => group.categories).map((line) => [line.id, line]),
  );
  return {
    error,
    isLoading: !data,
    lines: categories.map((id) => known.get(id)).filter((line) => line !== undefined),
  };
}
