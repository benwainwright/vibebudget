import { groupBy } from '../collections.ts';
import { LATE_DAYS } from '../matching.ts';
import type { Minor } from '../money.ts';
import { addDays, type IsoDate } from '../month.ts';
import { shares, unpaidPayments } from '../payments.ts';
import { HORIZON_DAYS } from './horizon.ts';
import type { AutoBudgetInput } from './types.ts';

export interface Bill {
  name: string;
  date: IsoDate;
  categoryId: string;
  cost: Minor;
}

/** Every unpaid payment out of a known category, by the day it needs its money: late ones need it today. */
export function unpaidBillsByDay(
  { schedules, paid, today }: AutoBudgetInput,
  knownCategories: ReadonlySet<string>,
): ReadonlyMap<IsoDate, readonly Bill[]> {
  const bills = schedules.flatMap((schedule) =>
    unpaidPayments(schedule, paid.get(schedule.id) ?? [], addDays(today, -LATE_DAYS), addDays(today, HORIZON_DAYS)).flatMap((payment) =>
      shares(schedule, payment).flatMap(({ categoryId, amount }): Bill[] =>
        amount !== null && amount < 0 && categoryId !== null && knownCategories.has(categoryId)
          ? [{ date: payment.date, name: schedule.name, categoryId, cost: -amount }]
          : [],
      ),
    ),
  );
  return groupBy(bills, ({ date }) => (date < today ? today : date));
}
