import { requirePresent } from './lookup.ts';
import { compareText } from './collections.ts';
import type { Minor } from './money.ts';
import { addDays, type IsoDate } from './month.ts';
import {
  LATE_DAYS,
  addPeriod,
  isPaid,
  listOccurrences,
  computeLongestPeriod,
  computeToleranceDays,
  type PaymentChange,
  type PaymentPart,
  type RecurringTransaction,
} from './matching.ts';
import { findDateBounds } from './query/bounds.ts';
import type { ExpectedPayment } from './types.ts';

type Schedule = Pick<RecurringTransaction, 'frequency' | 'anchorDate'> &
  Partial<Pick<RecurringTransaction, 'amount' | 'changes' | 'nextDate' | 'query'>>;

export function listPayments({ schedule, from, to }: { schedule: Schedule; from: IsoDate; to: IsoDate }): PaymentChange[] {
  const changes = (schedule.changes ?? []).filter((change) => listOccurrences({ schedule, from: change.due, to: change.due }).length > 0);
  const changed = new Set(changes.map((change) => change.due));
  return [
    ...listOccurrences({ schedule, from, to })
      .filter((date) => !changed.has(date))
      .map((date) => ({ due: date, date, amount: schedule.amount ?? null, splits: [] })),
    ...changes.filter((change) => change.date >= from && change.date <= to),
  ].toSorted((first, second) => first.date.localeCompare(second.date));
}

export const startOf = (schedule: Pick<RecurringTransaction, 'anchorDate' | 'query'>): IsoDate =>
  requirePresent([schedule.anchorDate ?? '', findDateBounds(schedule.query).from ?? ''].toSorted(compareText).pop());

interface PayDaysInput {
  schedules: readonly (Schedule & Pick<RecurringTransaction, 'isSalary' | 'query'>)[];
  from: IsoDate;
  to: IsoDate;
}

export const payDays = ({ schedules, from, to }: PayDaysInput): IsoDate[] =>
  [
    ...new Set(
      schedules
        .filter((schedule) => schedule.isSalary)
        .flatMap((schedule) => listPayments({ schedule, from, to }).filter((payment) => payment.due >= startOf(schedule)))
        .map((payment) => payment.date),
    ),
  ].toSorted(compareText);

interface UnpaidPaymentsInput {
  schedule: Schedule & { query: string };
  paid: readonly IsoDate[];
  from: IsoDate;
  to: IsoDate;
}

export function listUnpaidPayments({ schedule, paid, from, to }: UnpaidPaymentsInput): PaymentChange[] {
  const start = startOf(schedule);
  return listPayments({ schedule, from, to }).filter((payment) => payment.due >= start && !isPaid({ schedule, due: payment.date, paid }));
}

interface OwedBeforeInput {
  day: IsoDate;
  schedules: readonly RecurringTransaction[];
  paidBy: (scheduleId: string) => readonly IsoDate[];
  today: IsoDate;
}

export function sumOwedBefore({ day, schedules, paidBy, today }: OwedBeforeInput): Map<string, Minor> {
  const owed = new Map<string, Minor>();
  for (const schedule of schedules) {
    const unpaid = listUnpaidPayments({ schedule, paid: paidBy(schedule.id), from: addDays(today, -LATE_DAYS), to: addDays(day, -1) });
    for (const payment of unpaid) {
      for (const { categoryId, amount } of listShares(schedule, payment)) {
        if (categoryId !== null && amount !== null && amount < 0) {
          owed.set(categoryId, (owed.get(categoryId) ?? 0) - amount);
        }
      }
    }
  }
  return owed;
}

export function listShares<Amount extends Minor | null>(
  schedule: Pick<RecurringTransaction, 'categoryId'>,
  payment: Pick<PaymentChange, 'splits'> & { amount: Amount },
): { categoryId: string | null; amount: Amount | Minor }[] {
  if (payment.splits.length === 0) {
    return [{ categoryId: schedule.categoryId, amount: payment.amount }];
  }
  const totals = new Map<string, Minor>();
  for (const part of payment.splits) {
    totals.set(part.categoryId, (totals.get(part.categoryId) ?? 0) + part.amount);
  }
  return [...totals].map(([categoryId, amount]) => ({ categoryId, amount }));
}

export const NEXT_PAYMENT_MARGIN_DAYS = 34;

const LOOKAROUND_DAYS = 400;

export function findNextPayment(schedule: Schedule, lastDate: IsoDate | null): PaymentChange | null {
  const { anchorDate, frequency } = schedule;
  if (anchorDate === null) {
    return null;
  }

  const ahead = Math.max(LOOKAROUND_DAYS, frequency === 'once' ? 0 : computeLongestPeriod(frequency) + NEXT_PAYMENT_MARGIN_DAYS);
  const start = startOf({ anchorDate, query: schedule.query ?? '' });

  if (lastDate === null) {
    return (
      listPayments({ schedule, from: addDays(start, -LOOKAROUND_DAYS), to: addDays(start, ahead) }).find(
        (payment) => payment.due >= start,
      ) ?? null
    );
  }
  if (frequency === 'once') {
    return null;
  }
  const after = addDays(lastDate, computeToleranceDays(frequency));

  const from = requirePresent([addDays(after, 1), start].toSorted(compareText).pop());
  return listPayments({ schedule, from: addDays(after, 1), to: addDays(from, ahead) }).find((payment) => payment.due >= start) ?? null;
}

export function findNextDue(schedule: Schedule, lastDate: IsoDate | null): IsoDate | null {
  if (schedule.anchorDate !== null || schedule.frequency === 'once') {
    return findNextPayment(schedule, lastDate)?.date ?? null;
  }
  const next = lastDate === null ? null : addPeriod(lastDate, schedule.frequency);
  const end = findDateBounds(schedule.query ?? '').to;

  return next !== null && end !== null && next > end ? null : next;
}

interface ExpectedPaymentInput {
  schedule: RecurringTransaction;
  payment: PaymentChange;
  today: IsoDate;
}

export function buildExpectedPayment({ schedule, payment, today }: ExpectedPaymentInput): ExpectedPayment {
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

export function fitSplits<TPart extends PaymentPart>(splits: readonly TPart[], amount: Minor): TPart[] | null {
  const [first, ...others] = splits;
  if (!first) {
    return null;
  }
  const rest = others.reduce((left, part) => left - part.amount, amount);
  return rest !== 0 && rest > 0 === first.amount > 0 ? [{ ...first, amount: rest }, ...others] : null;
}
