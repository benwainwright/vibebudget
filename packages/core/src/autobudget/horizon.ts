import { requirePresent } from '#src/lookup.ts';
import { addDays, getLastDayOf, getMonthOf, type IsoDate, type Month } from '#src/month.ts';
import type { RecurringTransaction } from '#src/matching.ts';
import { payDays } from '#src/payments.ts';

export const MAX_PERIODS = 12;
export const HORIZON_DAYS = 400;

export const findLastDayOfMonth = (date: IsoDate): IsoDate => getLastDayOf(getMonthOf(date));

export function findPeriodMonth(start: IsoDate, end: IsoDate): Month {
  const days = new Map<Month, number>();
  for (let day = start; day <= end; day = addDays(day, 1)) {
    days.set(getMonthOf(day), (days.get(getMonthOf(day)) ?? 0) + 1);
  }
  let best = getMonthOf(start);
  for (const [month, count] of days) {
    if (count >= requirePresent(days.get(best))) {
      best = month;
    }
  }
  return best;
}

export const payDaysAfter = (schedules: readonly RecurringTransaction[], today: IsoDate): IsoDate[] =>
  payDays({ schedules, from: addDays(today, 1), to: addDays(today, HORIZON_DAYS) });
