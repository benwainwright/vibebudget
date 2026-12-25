import { addDays, lastDayOf, monthOf, type IsoDate, type Month } from '../month.ts';
import type { RecurringTransaction } from '../matching.ts';
import { payDays } from '../payments.ts';

/** Plans about a year ahead at most. */
export const MAX_PERIODS = 12;
export const HORIZON_DAYS = 400;

export const lastDayOfMonthWith = (date: IsoDate): IsoDate => lastDayOf(monthOf(date));

/** The month a period spends most of its days in; the later one on a tie. */
export function periodMonth(start: IsoDate, end: IsoDate): Month {
  const days = new Map<Month, number>();
  for (let day = start; day <= end; day = addDays(day, 1)) days.set(monthOf(day), (days.get(monthOf(day)) ?? 0) + 1);
  let best = monthOf(start);
  for (const [month, count] of days) if (count >= (days.get(best) as number)) best = month;
  return best;
}

/** The pay days after today, as far ahead as auto budget looks. */
export const payDaysAfter = (schedules: readonly RecurringTransaction[], today: IsoDate): IsoDate[] =>
  payDays(schedules, addDays(today, 1), addDays(today, HORIZON_DAYS));
