import { requirePresent } from '#src/lookup.ts';
import { LATE_DAYS, computeLongestPeriod, type PaymentChange, type RecurringTransaction } from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import { addDays, getMonthOf, type IsoDate } from '#src/month.ts';
import { NEXT_PAYMENT_MARGIN_DAYS, listPayments, listShares, listUnpaidPayments } from '#src/payments.ts';
import { LONGEST_MONTH_DAYS } from '#src/units.ts';
import { HORIZON_DAYS, findLastDayOfMonth } from './horizon.ts';
import type { AutoBudgetInput } from './types.ts';

interface Needed {
  now: Minor;
  next: Minor;
  unknown: boolean;
}

const listCostsByCategory = (schedule: RecurringTransaction, payment: PaymentChange): { categoryId: string; cost: Minor | null }[] =>
  listShares(schedule, payment).flatMap(({ categoryId, amount }) =>
    categoryId !== null && (amount === null || amount < 0) ? { categoryId, cost: amount === null ? null : -amount } : [],
  );

interface CountedPaymentsInput {
  schedule: RecurringTransaction;
  paid: readonly IsoDate[];
  today: IsoDate;
  nextEnd: IsoDate;
  ahead: IsoDate;
}

function listCountedPayments({ schedule, paid, today, nextEnd, ahead }: CountedPaymentsInput) {
  const unpaid = listUnpaidPayments({ schedule, paid, from: addDays(today, -LATE_DAYS), to: ahead });
  const soon = unpaid.filter((payment) => payment.date <= nextEnd);
  return computeLongestGap(schedule) > LONGEST_MONTH_DAYS && soon.length === 0 ? unpaid.slice(0, 1) : soon;
}

const computeLongestGap = ({ frequency }: RecurringTransaction): number =>
  frequency === 'once' ? HORIZON_DAYS : computeLongestPeriod(frequency);

function addCost({ needed, cost, isNextMonths }: { needed: Needed; cost: Minor | null; isNextMonths: boolean }): Needed {
  if (cost === null) {
    return { ...needed, unknown: true };
  }
  return isNextMonths ? { ...needed, next: needed.next + cost } : { ...needed, now: needed.now + cost };
}

export function computePaymentsNeed(
  { schedules, paid, today }: AutoBudgetInput,
  own: (categoryId: string) => Minor,
): Map<string, Minor | null> {
  const monthEnd = findLastDayOfMonth(today);
  const nextEnd = findLastDayOfMonth(addDays(monthEnd, 1));
  const totals = new Map<string, Needed>();
  for (const schedule of schedules) {
    const ahead = addDays(today, Math.max(HORIZON_DAYS, computeLongestGap(schedule) + NEXT_PAYMENT_MARGIN_DAYS));
    const expected = listPayments({ schedule, from: addDays(`${getMonthOf(today)}-01`, -LATE_DAYS), to: ahead });
    const costs = expected.flatMap((payment) => listCostsByCategory(schedule, payment));
    for (const { categoryId } of costs) {
      if (!totals.has(categoryId)) {
        totals.set(categoryId, { now: 0, next: 0, unknown: false });
      }
    }
    const counted = listCountedPayments({ schedule, paid: paid.get(schedule.id) ?? [], today, nextEnd, ahead });
    for (const payment of counted) {
      const isNextMonths = payment.date > monthEnd && payment.date <= nextEnd;
      for (const { categoryId, cost } of listCostsByCategory(schedule, payment)) {
        const needed = requirePresent(totals.get(categoryId));
        totals.set(categoryId, addCost({ needed, cost, isNextMonths }));
      }
    }
  }
  return new Map([...totals].map(([id, { now, next, unknown }]) => [id, unknown ? null : now + Math.max(next - Math.max(own(id), 0), 0)]));
}
