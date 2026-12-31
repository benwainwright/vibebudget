import { getCurrentMonth } from '@budget/core';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { useBudget } from '#src/queries/use-queries.ts';

export function useOverspent() {
  const budget = useBudget(getCurrentMonth());
  const lines = (budget.data?.groups ?? []).flatMap((group) => group.categories);
  return { error: findLoadError(budget), over: lines.filter((line) => line.available < 0) };
}
