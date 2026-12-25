import { addDays, DAYS_PER_WEEK, type IsoDate, LONGEST_MONTH_DAYS, type Month, type TargetUnit } from '@budget/core';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const UNITS: { value: TargetUnit; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

export const LAST_DAY = LONGEST_MONTH_DAYS;

export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export function firstWeekday(month: Month, day: number): IsoDate {
  const first = `${month}-01`;
  return addDays(first, (day - weekday(first) + DAYS_PER_WEEK) % DAYS_PER_WEEK);
}
