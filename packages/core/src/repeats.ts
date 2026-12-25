import { addDays, addMonthsToDate, daysBetween, monthOf, monthsBetween, type IsoDate } from './month.ts';
import { DAYS_PER_WEEK, LONGEST_MONTH_DAYS, LONGEST_YEAR_DAYS, MONTHS_PER_YEAR } from './units.ts';

export const REPEAT_UNITS = ['days', 'weeks', 'months', 'years'] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];

export interface Repeat {
  count: number;
  unit: RepeatUnit;
}

const UNIT_LENGTHS: Record<RepeatUnit, { days: number } | { months: number }> = {
  days: { days: 1 },
  weeks: { days: DAYS_PER_WEEK },
  months: { months: 1 },
  years: { months: MONTHS_PER_YEAR },
};

export function addRepeats(date: IsoDate, { count, unit }: Repeat, times: number): IsoDate {
  const length = UNIT_LENGTHS[unit];
  return 'days' in length ? addDays(date, count * length.days * times) : addMonthsToDate(date, count * length.months * times);
}

function repeatsUntil(anchor: IsoDate, { count, unit }: Repeat, from: IsoDate): number {
  const length = UNIT_LENGTHS[unit];
  if ('days' in length) return Math.floor(daysBetween(anchor, from) / (count * length.days));
  return Math.floor(monthsBetween(monthOf(anchor), monthOf(from)) / (count * length.months)) - 1;
}

export function repeatDates(anchor: IsoDate, repeat: Repeat, from: IsoDate, to: IsoDate): IsoDate[] {
  const dates: IsoDate[] = [];
  let times = repeatsUntil(anchor, repeat, from);
  for (let date = addRepeats(anchor, repeat, times); date <= to; date = addRepeats(anchor, repeat, ++times)) {
    if (date >= from) dates.push(date);
  }
  return dates;
}

const LONGEST_UNIT_DAYS: Record<RepeatUnit, number> = {
  days: 1,
  weeks: DAYS_PER_WEEK,
  months: LONGEST_MONTH_DAYS,
  years: LONGEST_YEAR_DAYS,
};

export const longestRepeatDays = ({ count, unit }: Repeat): number => count * LONGEST_UNIT_DAYS[unit];
