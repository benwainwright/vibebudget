import { valueFor } from './lookup.ts';
import {
  addDays,
  addMonthsToDate,
  daysBetween,
  monthOf,
  monthsBetween,
  type IsoDate,
} from './month.ts';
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

export function addRepeats({
  date,
  repeat: { count, unit },
  times,
}: {
  date: IsoDate;
  repeat: Repeat;
  times: number;
}): IsoDate {
  const length = valueFor(UNIT_LENGTHS, unit);
  return 'days' in length
    ? addDays(date, count * length.days * times)
    : addMonthsToDate(date, count * length.months * times);
}

function repeatsUntil({
  anchor,
  repeat: { count, unit },
  from,
}: {
  anchor: IsoDate;
  repeat: Repeat;
  from: IsoDate;
}): number {
  const length = valueFor(UNIT_LENGTHS, unit);
  return 'days' in length
    ? Math.floor(daysBetween(anchor, from) / (count * length.days))
    : Math.floor(monthsBetween(monthOf(anchor), monthOf(from)) / (count * length.months)) - 1;
}

export function repeatDates({
  anchor,
  repeat,
  from,
  to,
}: {
  anchor: IsoDate;
  repeat: Repeat;
  from: IsoDate;
  to: IsoDate;
}): IsoDate[] {
  const dates: IsoDate[] = [];
  let times = repeatsUntil({ anchor, repeat, from });
  for (
    let date = addRepeats({ date: anchor, repeat, times });
    date <= to;
    date = addRepeats({ date: anchor, repeat, times: ++times })
  ) {
    if (date >= from) {
      dates.push(date);
    }
  }
  return dates;
}

const LONGEST_UNIT_DAYS: Record<RepeatUnit, number> = {
  days: 1,
  weeks: DAYS_PER_WEEK,
  months: LONGEST_MONTH_DAYS,
  years: LONGEST_YEAR_DAYS,
};

export const longestRepeatDays = ({ count, unit }: Repeat): number =>
  count * valueFor(LONGEST_UNIT_DAYS, unit);
