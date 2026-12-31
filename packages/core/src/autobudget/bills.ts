import { groupBy } from '#src/collections.ts';
import { LATE_DAYS } from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import { addDays, type IsoDate } from '#src/month.ts';
import { listShares, listUnpaidPayments } from '#src/payments.ts';
import { HORIZON_DAYS } from './horizon.ts';
import type { AutoBudgetInput } from './types.ts';

export interface Bill {
  name: string;
  date: IsoDate;
  categoryId: string;
  cost: Minor;
}

export function groupUnpaidBillsByDay(
  { schedules, paid, today }: AutoBudgetInput,
  knownCategories: ReadonlySet<string>,
): ReadonlyMap<IsoDate, readonly Bill[]> {
  const bills = schedules.flatMap((schedule) =>
    listUnpaidPayments({
      schedule,
      paid: paid.get(schedule.id) ?? [],
      from: addDays(today, -LATE_DAYS),
      to: addDays(today, HORIZON_DAYS),
    }).flatMap((payment) =>
      listShares(schedule, payment).flatMap(({ categoryId, amount }): Bill[] =>
        categoryId !== null && amount !== null && amount < 0 && knownCategories.has(categoryId)
          ? [{ date: payment.date, name: schedule.name, categoryId, cost: -amount }]
          : [],
      ),
    ),
  );
  return groupBy(bills, ({ date }) => (date < today ? today : date));
}
