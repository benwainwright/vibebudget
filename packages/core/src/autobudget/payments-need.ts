import { LATE_DAYS, longestPeriod, type PaymentChange, type RecurringTransaction } from '../matching.ts';
import type { Minor } from '../money.ts';
import { addDays, monthOf, type IsoDate } from '../month.ts';
import { NEXT_PAYMENT_MARGIN_DAYS, payments, shares, unpaidPayments } from '../payments.ts';
import { LONGEST_MONTH_DAYS } from '../units.ts';
import { HORIZON_DAYS, lastDayOfMonthWith } from './horizon.ts';
import type { AutoBudgetInput } from './types.ts';

interface Needed {
  now: Minor;
  next: Minor;
  unknown: boolean;
}

/** What a payment takes from each category, with a null cost when its amount isn't known. */
const costsByCategory = (schedule: RecurringTransaction, payment: PaymentChange): { categoryId: string; cost: Minor | null }[] =>
  shares(schedule, payment).flatMap(({ categoryId, amount }) =>
    categoryId !== null && (amount === null || amount < 0) ? [{ categoryId, cost: amount === null ? null : -amount }] : [],
  );

/** The unpaid payments that count: of the ones after `nextEnd`, only the first of a schedule that comes round less than monthly. */
function countedPayments(schedule: RecurringTransaction, paid: readonly IsoDate[], today: IsoDate, nextEnd: IsoDate, ahead: IsoDate) {
  const unpaid = unpaidPayments(schedule, paid, addDays(today, -LATE_DAYS), ahead);
  const soon = unpaid.filter((payment) => payment.date <= nextEnd);
  return longestGap(schedule) > LONGEST_MONTH_DAYS && soon.length === 0 ? unpaid.slice(0, 1) : soon;
}

const longestGap = ({ frequency }: RecurringTransaction): number => (frequency === 'once' ? HORIZON_DAYS : longestPeriod(frequency));

function addCost(needed: Needed, cost: Minor | null, isNextMonths: boolean): Needed {
  if (cost === null) return { ...needed, unknown: true };
  return isNextMonths ? { ...needed, next: needed.next + cost } : { ...needed, now: needed.now + cost };
}

/**
 * What each category's scheduled payments still need of the money it has this
 * month, for the categories that have any: ones due since a month before this
 * one began, or to come. Null when a payment's amount isn't known.
 *
 * That's its unpaid payments up to the end of the month, late ones included,
 * and next month's as far as the money next month has of its own (`own`)
 * doesn't cover them. The next payment of a schedule that comes round less
 * than monthly, or once, counts whenever it's due, as you could be saving up
 * for it.
 */
export function paymentsNeed({ schedules, paid, today }: AutoBudgetInput, own: (categoryId: string) => Minor): Map<string, Minor | null> {
  const monthEnd = lastDayOfMonthWith(today);
  const nextEnd = lastDayOfMonthWith(addDays(monthEnd, 1));
  const totals = new Map<string, Needed>();
  for (const schedule of schedules) {
    const ahead = addDays(today, Math.max(HORIZON_DAYS, longestGap(schedule) + NEXT_PAYMENT_MARGIN_DAYS));
    const expected = payments(schedule, addDays(`${monthOf(today)}-01`, -LATE_DAYS), ahead);
    for (const { categoryId } of expected.flatMap((payment) => costsByCategory(schedule, payment))) {
      if (!totals.has(categoryId)) totals.set(categoryId, { now: 0, next: 0, unknown: false });
    }
    for (const payment of countedPayments(schedule, paid.get(schedule.id) ?? [], today, nextEnd, ahead)) {
      const isNextMonths = payment.date > monthEnd && payment.date <= nextEnd;
      for (const { categoryId, cost } of costsByCategory(schedule, payment)) {
        totals.set(categoryId, addCost(totals.get(categoryId) as Needed, cost, isNextMonths));
      }
    }
  }
  return new Map([...totals].map(([id, { now, next, unknown }]) => [id, unknown ? null : now + Math.max(next - Math.max(own(id), 0), 0)]));
}
