import { currentMonth } from '@budget/core';
import { useBudget } from '#src/queries/use-queries.ts';

export function useOverspent() {
  const { data, error } = useBudget(currentMonth());
  return {
    error,
    over: (data?.groups ?? [])
      .flatMap((group) => group.categories)
      .filter((line) => line.available < 0),
  };
}
