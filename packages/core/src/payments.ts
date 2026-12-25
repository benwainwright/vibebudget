import type { Minor } from './money.ts';
import { addDays, type IsoDate } from './month.ts';
import {
  LATE_DAYS,
  addPeriod,
  isPaid,
  occurrences,
  longestPeriod,
  toleranceDays,
  type PaymentChange,
  type PaymentPart,
  type RecurringTransaction,
} from './matching.ts';
import { dateBounds } from './query/index.ts';
import type { ExpectedPayment } from './types.ts';

/** What working out a schedule's payments needs. */
type Schedule = Pick<RecurringTransaction, 'frequency' | 'anchorDate'> &
  Partial<Pick<RecurringTransaction, 'amount' | 'changes' | 'nextDate' | 'query'>>;

/**
 * A schedule's payments from `from` to `to`, inclusive, by date: as the
 * schedule has them, but for any you changed, which have the date, amount
 * and split you gave them.
 */
export function payments(schedule: Schedule, from: IsoDate, to: IsoDate): PaymentChange[] {
  // A change to a date the schedule no longer falls on, as it has been edited since, means nothing now.
  const changes = (schedule.changes ?? []).filter((change) => occurrences(schedule, change.due, change.due).length > 0);
  const changed = new Set(changes.map((change) => change.due));
  return [
    ...occurrences(schedule, from, to)
      .filter((date) => !changed.has(date))
      .map((date) => ({ due: date, date, amount: schedule.amount ?? null, splits: [] })),
    ...changes.filter((change) => change.date >= from && change.date <= to),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** The first day a schedule expects a payment due: when it starts, or its query's first date if that's later. */
export const startOf = (schedule: Pick<RecurringTransaction, 'anchorDate' | 'query'>): IsoDate =>
  [schedule.anchorDate ?? '', dateBounds(schedule.query).from ?? ''].sort().pop() as IsoDate;

/** The pay days from `from` to `to`, by date: when each salary is due, from its first on. */
export const payDays = (
  schedules: readonly (Schedule & Pick<RecurringTransaction, 'isSalary' | 'query'>)[],
  from: IsoDate,
  to: IsoDate,
): IsoDate[] =>
  [
    ...new Set(
      schedules
        .filter((schedule) => schedule.isSalary)
        .flatMap((schedule) => payments(schedule, from, to).filter((payment) => payment.due >= startOf(schedule)))
        .map((payment) => payment.date),
    ),
  ].sort();

/**
 * A schedule's payments from `from` to `to` that nothing in `paid` settles.
 * None from before it starts, or before its query's first date.
 */
export function unpaidPayments(
  schedule: Schedule & { query: string },
  paid: readonly IsoDate[],
  from: IsoDate,
  to: IsoDate,
): PaymentChange[] {
  const start = startOf(schedule);
  return payments(schedule, from, to).filter((payment) => payment.due >= start && !isPaid(schedule, payment.date, paid));
}

/**
 * What each category's unpaid payments due before `day` still need, ones late
 * by up to a month included: the part of what it has that won't be left by then.
 */
export function owedBefore(
  day: IsoDate,
  schedules: readonly RecurringTransaction[],
  paidBy: (scheduleId: string) => readonly IsoDate[],
  today: IsoDate,
): Map<string, Minor> {
  const owed = new Map<string, Minor>();
  for (const schedule of schedules) {
    for (const payment of unpaidPayments(schedule, paidBy(schedule.id), addDays(today, -LATE_DAYS), addDays(day, -1))) {
      for (const { categoryId, amount } of shares(schedule, payment)) {
        if (categoryId !== null && amount !== null && amount < 0) owed.set(categoryId, (owed.get(categoryId) ?? 0) - amount);
      }
    }
  }
  return owed;
}

/** What a payment gives, or takes from, each category: the schedule's own one, unless you split it. */
export function shares(
  schedule: Pick<RecurringTransaction, 'categoryId'>,
  payment: Pick<PaymentChange, 'amount' | 'splits'>,
): { categoryId: string | null; amount: Minor | null }[] {
  if (payment.splits.length === 0) return [{ categoryId: schedule.categoryId, amount: payment.amount }];
  const totals = new Map<string, Minor>();
  for (const part of payment.splits) totals.set(part.categoryId, (totals.get(part.categoryId) ?? 0) + part.amount);
  return [...totals].map(([categoryId, amount]) => ({ categoryId, amount }));
}

/** Days past a schedule's longest gap that are sure to reach its next payment, however late the last was. */
export const NEXT_PAYMENT_MARGIN_DAYS = 34;
/** Far enough either side for any payment moved from its usual date. */
const LOOKAROUND_DAYS = 400;

/**
 * The next payment. A series with a known date follows its calendar from the
 * last payment seen. A one-off is next until it has been paid. Null for a
 * series without a date, which has no calendar: see `nextDue`.
 */
export function nextPayment(schedule: Schedule, lastDate: IsoDate | null): PaymentChange | null {
  const { anchorDate, frequency } = schedule;
  if (anchorDate === null) return null;
  // Far enough ahead for the next one, however long that is.
  const ahead = Math.max(LOOKAROUND_DAYS, frequency === 'once' ? 0 : longestPeriod(frequency) + NEXT_PAYMENT_MARGIN_DAYS);
  const start = startOf({ anchorDate, query: schedule.query ?? '' });
  // The first could have been brought forward, to before the series starts.
  if (lastDate === null) {
    return payments(schedule, addDays(start, -LOOKAROUND_DAYS), addDays(start, ahead)).find((payment) => payment.due >= start) ?? null;
  }
  if (frequency === 'once') return null;
  const after = addDays(lastDate, toleranceDays(frequency));
  // Payments from before it starts can match it, but none are expected until then.
  const from = [addDays(after, 1), start].sort().pop() as IsoDate;
  return payments(schedule, addDays(after, 1), addDays(from, ahead)).find((payment) => payment.due >= start) ?? null;
}

/** When the next payment is due. A series without a known date follows on from the last payment. */
export function nextDue(schedule: Schedule, lastDate: IsoDate | null): IsoDate | null {
  if (schedule.anchorDate !== null || schedule.frequency === 'once') return nextPayment(schedule, lastDate)?.date ?? null;
  const next = lastDate === null ? null : addPeriod(lastDate, schedule.frequency);
  const end = dateBounds(schedule.query ?? '').to;
  // Nothing more is due once a series has ended.
  return next !== null && end !== null && next > end ? null : next;
}

/** A payment still to come, with what changing it needs to know. */
export function expectedPayment(schedule: RecurringTransaction, payment: PaymentChange, today: IsoDate): ExpectedPayment {
  return {
    recurringId: schedule.id,
    name: schedule.name,
    date: payment.date,
    amount: payment.amount,
    status: payment.date < today ? 'late' : 'due',
    due: payment.due,
    splits: payment.splits,
    usual: { amount: schedule.amount, categoryId: schedule.categoryId, isSalary: schedule.isSalary },
  };
}

/**
 * The split you planned for a payment, for the amount it really came to: the
 * first part takes up the difference. Null when that would leave the first
 * part nothing, or going the other way.
 */
export function fitSplits(splits: readonly PaymentPart[], amount: Minor): PaymentPart[] | null {
  const [first, ...others] = splits;
  if (!first) return null;
  const rest = others.reduce((left, part) => left - part.amount, amount);
  return rest !== 0 && rest > 0 === first.amount > 0 ? [{ ...first, amount: rest }, ...others] : null;
}
