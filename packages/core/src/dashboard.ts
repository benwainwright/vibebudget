import { addDays, isPaid, occurrences, TOLERANCE_DAYS, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { dateBounds } from './query/index.ts';
import { addMonths, monthOf, type IsoDate } from './month.ts';
import type { ScheduleMatch } from './scheduled.ts';
import type { BudgetMonth, ScheduledPayment } from './types.ts';

/** How far either side of today to look for pay days. */
const PAY_LOOKAROUND_DAYS = 62;

/** The pay period today is in: from the last pay day to the day before the next. */
export interface PayPeriod {
  from: IsoDate;
  to: IsoDate;
  /** False when no scheduled pay marks it, so the period is this calendar month. */
  fromPay: boolean;
}

export function payPeriod(recurring: readonly RecurringTransaction[], today: IsoDate): PayPeriod {
  const days = [
    ...new Set(
      recurring
        .filter((schedule) => schedule.isSalary)
        .flatMap((schedule) => occurrences(schedule, addDays(today, -PAY_LOOKAROUND_DAYS), addDays(today, PAY_LOOKAROUND_DAYS))),
    ),
  ].sort();
  const last = days.filter((day) => day <= today).pop();
  const next = days.find((day) => day > today);
  const month = monthOf(today);
  return {
    from: last ?? `${month}-01`,
    to: next ? addDays(next, -1) : addDays(`${addMonths(month, 1)}-01`, -1),
    fromPay: last !== undefined || next !== undefined,
  };
}

/** A category whose money doesn't cover the bills still to pay this pay period. */
export interface BillAtRisk {
  categoryId: string;
  name: string;
  available: Minor;
  /** What the unpaid bills this period come to. */
  needed: Minor;
  /** How much more the category needs. */
  short: Minor;
  payments: ScheduledPayment[];
}

/** The bills a category still has to pay this pay period. */
export interface BillsDue {
  categoryId: string;
  /** What they come to. */
  needed: Minor;
  /** Soonest first. */
  payments: ScheduledPayment[];
}

/** Each category's scheduled bills not yet paid this pay period, soonest first. */
export function billsDue(
  budget: BudgetMonth,
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  period: PayPeriod,
  today: IsoDate,
): BillsDue[] {
  const lines = new Set(budget.groups.flatMap((group) => group.categories).map((line) => line.id));
  const unpaid = new Map<string, ScheduledPayment[]>();
  for (const schedule of recurring) {
    if (schedule.categoryId === null || !lines.has(schedule.categoryId) || schedule.amount === null || schedule.amount >= 0) continue;
    const paid = matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
    for (const date of occurrences(schedule, period.from, period.to)) {
      if (isPaid(schedule, date, paid)) continue;
      const status = addDays(date, TOLERANCE_DAYS[schedule.frequency]) < today ? 'late' : 'due';
      const list = unpaid.get(schedule.categoryId) ?? [];
      list.push({ recurringId: schedule.id, name: schedule.name, date, amount: schedule.amount, status });
      unpaid.set(schedule.categoryId, list);
    }
  }
  return [...unpaid].map(([categoryId, payments]) => ({
    categoryId,
    needed: payments.reduce((sum, payment) => sum - (payment.amount as Minor), 0),
    payments: payments.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)),
  }));
}

/**
 * The categories that can't cover the bills still to pay this pay period,
 * going by what each has available in `budget` (this month's).
 */
export function billsAtRisk(
  budget: BudgetMonth,
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  period: PayPeriod,
  today: IsoDate,
): BillAtRisk[] {
  const lines = new Map(budget.groups.flatMap((group) => group.categories).map((line) => [line.id, line]));
  const risks: BillAtRisk[] = [];
  for (const { categoryId, needed, payments } of billsDue(budget, recurring, matches, period, today)) {
    const line = lines.get(categoryId) as NonNullable<ReturnType<typeof lines.get>>;
    const short = needed - Math.max(0, line.available);
    if (short <= 0) continue;
    risks.push({ categoryId, name: line.name, available: line.available, needed, short, payments });
  }
  return risks.sort(
    (a, b) =>
      (a.payments[0] as ScheduledPayment).date.localeCompare((b.payments[0] as ScheduledPayment).date) || a.name.localeCompare(b.name),
  );
}

/** How far ahead the home page lists scheduled payments. */
export const UPCOMING_DAYS = 7;
/** How long a payment that never came stays on the home page as overdue. */
export const OVERDUE_DAYS = 31;

/**
 * Scheduled payments, in or out, due in the next week and not yet seen, then
 * ones whose date has passed without a matching transaction (up to a month
 * back, and not from before a schedule starts or matches from), by date.
 * A payment leaves the list once a transaction matches it, or you dismiss it.
 */
export function upcomingPayments(
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  today: IsoDate,
): ScheduledPayment[] {
  const upcoming: ScheduledPayment[] = [];
  for (const schedule of recurring) {
    const paid = matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
    // Nothing before the schedule starts, or before its query's first date, or more than a month back.
    const from = [addDays(today, -OVERDUE_DAYS), schedule.anchorDate ?? '', dateBounds(schedule.query).from ?? ''].sort().pop() as IsoDate;
    for (const date of occurrences(schedule, from, addDays(today, UPCOMING_DAYS))) {
      if (isPaid(schedule, date, paid)) continue;
      upcoming.push({
        recurringId: schedule.id,
        name: schedule.name,
        date,
        amount: schedule.amount,
        status: date < today ? 'late' : 'due',
      });
    }
  }
  return upcoming.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** What the home page shows, besides account balances. */
export interface Dashboard {
  period: PayPeriod;
  billsAtRisk: BillAtRisk[];
  /** Every category's bills still to pay this pay period, whether it can cover them or not. */
  billsDue: BillsDue[];
  /** Scheduled payments due in the next week, and ones that are overdue. */
  upcoming: ScheduledPayment[];
  /** On-budget transactions this month, then pending card payments, with no category yet; oldest first. */
  toCategorise: ToCategorise[];
  /** The month those transactions are in ("YYYY-MM"). */
  month: string;
}

/** A transaction, or a pending card payment, that still needs a category. */
export interface ToCategorise {
  /** The transaction's id, or "pending:" then a pending payment's account and the bank's id for it. */
  key: string;
  accountId: string;
  /** A pending payment's id at the bank; null for a transaction. */
  importId: string | null;
  date: IsoDate;
  amount: Minor;
  payee: string;
  memo: string;
}
