import type { TargetUnit, Month } from '@budget/core';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const UNITS: { value: TargetUnit; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

export const LAST_DAY = 31;

export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export const pad = (value: number) => String(value).padStart(2, '0');

export function firstWeekday(month: Month, day: number): string {
  const first = `${month}-01`;
  const date = new Date(`${first}T00:00:00Z`);
  date.setUTCDate(1 + ((day - date.getUTCDay() + 7) % 7));
  return date.toISOString().slice(0, 10);
}
