import { required } from '#src/lookup.ts';
import {
  LATE_DAYS,
  longestPeriod,
  type PaymentChange,
  type RecurringTransaction,
} from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import { addDays, monthOf, type IsoDate } from '#src/month.ts';
import { NEXT_PAYMENT_MARGIN_DAYS, payments, shares, unpaidPayments } from '#src/payments.ts';
import { LONGEST_MONTH_DAYS } from '#src/units.ts';
import { HORIZON_DAYS, lastDayOfMonthWith } from './horizon.ts';
import type { AutoBudgetInput } from './types.ts';

interface Needed {
  now: Minor;
  next: Minor;
  unknown: boolean;
}

const costsByCategory = (
  schedule: RecurringTransaction,
  payment: PaymentChange,
): { categoryId: string; cost: Minor | null }[] =>
  shares(schedule, payment).flatMap(({ categoryId, amount }) =>
    categoryId !== null && (amount === null || amount < 0)
      ? { categoryId, cost: amount === null ? null : -amount }
      : [],
  );

interface CountedPaymentsInput {
  schedule: RecurringTransaction;
  paid: readonly IsoDate[];
  today: IsoDate;
  nextEnd: IsoDate;
  ahead: IsoDate;
}

function countedPayments({ schedule, paid, today, nextEnd, ahead }: CountedPaymentsInput) {
  const unpaid = unpaidPayments({ schedule, paid, from: addDays(today, -LATE_DAYS), to: ahead });
  const soon = unpaid.filter((payment) => payment.date <= nextEnd);
  return longestGap(schedule) > LONGEST_MONTH_DAYS && soon.length === 0 ? unpaid.slice(0, 1) : soon;
}

const longestGap = ({ frequency }: RecurringTransaction): number =>
  frequency === 'once' ? HORIZON_DAYS : longestPeriod(frequency);

function addCost({
  needed,
  cost,
  isNextMonths,
}: {
  needed: Needed;
  cost: Minor | null;
  isNextMonths: boolean;
}): Needed {
  if (cost === null) {
    return { ...needed, unknown: true };
  }
  return isNextMonths
    ? { ...needed, next: needed.next + cost }
    : { ...needed, now: needed.now + cost };
}

export function paymentsNeed(
  { schedules, paid, today }: AutoBudgetInput,
  own: (categoryId: string) => Minor,
): Map<string, Minor | null> {
  const monthEnd = lastDayOfMonthWith(today);
  const nextEnd = lastDayOfMonthWith(addDays(monthEnd, 1));
  const totals = new Map<string, Needed>();
  for (const schedule of schedules) {
    const ahead = addDays(
      today,
      Math.max(HORIZON_DAYS, longestGap(schedule) + NEXT_PAYMENT_MARGIN_DAYS),
    );
    const expected = payments({
      schedule,
      from: addDays(`${monthOf(today)}-01`, -LATE_DAYS),
      to: ahead,
    });
    const costs = expected.flatMap((payment) => costsByCategory(schedule, payment));
    for (const { categoryId } of costs) {
      if (!totals.has(categoryId)) {
        totals.set(categoryId, { now: 0, next: 0, unknown: false });
      }
    }
    const counted = countedPayments({
      schedule,
      paid: paid.get(schedule.id) ?? [],
      today,
      nextEnd,
      ahead,
    });
    for (const payment of counted) {
      const isNextMonths = payment.date > monthEnd && payment.date <= nextEnd;
      for (const { categoryId, cost } of costsByCategory(schedule, payment)) {
        const needed = required(totals.get(categoryId));
        totals.set(categoryId, addCost({ needed, cost, isNextMonths }));
      }
    }
  }
  return new Map(
    [...totals].map(([id, { now, next, unknown }]) => [
      id,
      unknown ? null : now + Math.max(next - Math.max(own(id), 0), 0),
    ]),
  );
}
