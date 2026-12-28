import { DAYS_PER_WEEK, daysBetween, type IsoDate } from '@budget/core';

export type DateDivider = 'day' | 'week';

const A_MONDAY = '2024-01-01';

const weekNumberOf = (date: IsoDate) => Math.floor(daysBetween(A_MONDAY, date) / DAYS_PER_WEEK);

export function dividerBetween(earlier: IsoDate | undefined, later: IsoDate): DateDivider | undefined {
  if (earlier === undefined || earlier === later) {
    return undefined;
  }
  return weekNumberOf(earlier) === weekNumberOf(later) ? 'day' : 'week';
}
