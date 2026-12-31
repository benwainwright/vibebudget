import { DAYS_PER_WEEK, computeDaysBetween, type IsoDate } from '@budget/core';

export type DateDivider = 'day' | 'week';

const A_MONDAY = '2024-01-01';

const computeWeekNumberOf = (date: IsoDate) => Math.floor(computeDaysBetween(A_MONDAY, date) / DAYS_PER_WEEK);

export function findDividerBetween(earlier: IsoDate | undefined, later: IsoDate): DateDivider | undefined {
  if (earlier === undefined || earlier === later) {
    return undefined;
  }
  return computeWeekNumberOf(earlier) === computeWeekNumberOf(later) ? 'day' : 'week';
}
