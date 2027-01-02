import { computeDaysBetween, getLastDayOf, getMonthOf } from '@budget/core';
import { findToday } from '#src/lib/find-today.ts';
import { useDashboard } from '#src/queries/use-queries.ts';

export function useRunningOut() {
  const { data } = useDashboard();
  const today = findToday();
  const month = getMonthOf(today);
  return {
    month,
    daysLeft: computeDaysBetween(today, getLastDayOf(month)),
    paces: (data?.paces ?? []).filter(({ runsOutOn }) => runsOutOn !== null),
  };
}
