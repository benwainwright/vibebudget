import { toleranceDays, type RecurringTransaction } from './matching.ts';
import { linesOf } from './budget/index.ts';
import { groupBy } from './collections.ts';
import type { Minor } from './money.ts';
import { addDays, lastDayOf, monthOf, type IsoDate } from './month.ts';
import { expectedPayment, payDays, payments, shares, unpaidPayments } from './payments.ts';
import type { ScheduleMatch } from './scheduled.ts';
import type { BudgetMonth, ExpectedPayment, PendingTransaction, ScheduledPayment, Transaction } from './types.ts';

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
  const [next] = payDays(recurring, addDays(today, 1), addDays(today, PAY_LOOKAROUND_DAYS));
  // A salary is given one date to count from, such as the next, so ones before it count as already paid.
  const last = recurring
    .filter((schedule) => schedule.isSalary)
    .flatMap((schedule) => payments(schedule, addDays(today, -PAY_LOOKAROUND_DAYS), today))
    .map((payment) => payment.date)
    .sort()
    .pop();
  const month = monthOf(today);
  return {
    from: last ?? `${month}-01`,
    to: next ? addDays(next, -1) : lastDayOf(month),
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

/**
 * The part of a category's bills its money this month has to pay. Bills in a
 * later month are paid from what that month has of its own first, soonest
 * first; one that only partly covers is left with the rest of its amount.
 */
function fromThisMonth(bills: readonly ScheduledPayment[], monthEnd: IsoDate, own: Minor): ScheduledPayment[] {
  let left = Math.max(own, 0);
  return bills.flatMap((bill) => {
    if (bill.date <= monthEnd) return [bill];
    const cost = -(bill.amount as Minor);
    const covered = Math.min(cost, left);
    left -= covered;
    return covered === cost ? [] : [{ ...bill, amount: covered - cost }];
  });
}

type CategoryBill = ScheduledPayment & { categoryId: string };

/** What a schedule's payments not yet seen in a pay period take from each category. */
function unpaidBills(schedule: RecurringTransaction, matches: readonly ScheduleMatch[], period: PayPeriod, today: IsoDate): CategoryBill[] {
  const paid = matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
  return unpaidPayments(schedule, paid, period.from, period.to).flatMap((payment) => {
    const { date } = payment;
    const status = addDays(date, toleranceDays(schedule.frequency)) < today ? 'late' : 'due';
    return shares(schedule, payment).flatMap(({ categoryId, amount }): CategoryBill[] =>
      categoryId === null || amount === null || amount >= 0
        ? []
        : [{ categoryId, recurringId: schedule.id, name: schedule.name, date, amount, status }],
    );
  });
}

const availableByCategory = (budget: BudgetMonth) => new Map(linesOf(budget).map((line) => [line.id, line.available]));

/**
 * Each category's scheduled bills not yet paid this pay period, soonest first.
 *
 * A pay period usually runs into the next month, which has money of its own
 * assigned to it. `later` is the budget of the month the period ends in: bills
 * after this month only count as far as that money doesn't cover them.
 */
export function billsDue(
  budget: BudgetMonth,
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  period: PayPeriod,
  today: IsoDate,
  later: BudgetMonth = budget,
): BillsDue[] {
  const available = availableByCategory(budget);
  const availableLater = availableByCategory(later);
  const unpaid = recurring
    .flatMap((schedule) => unpaidBills(schedule, matches, period, today))
    .filter((bill) => available.has(bill.categoryId));
  return [...groupBy(unpaid, (bill) => bill.categoryId)].flatMap(([categoryId, bills]) => {
    // What's left over from this month is in the later month's money too; overspending isn't.
    const own = (availableLater.get(categoryId) as Minor) - Math.max(available.get(categoryId) as Minor, 0);
    const sorted = bills.map(({ categoryId: _, ...bill }) => bill).sort(soonestFirst);
    const payments = fromThisMonth(sorted, lastDayOf(monthOf(today)), own);
    if (payments.length === 0) return [];
    return [{ categoryId, needed: payments.reduce((total, payment) => total - (payment.amount as Minor), 0), payments }];
  });
}

/**
 * The categories that can't cover the bills still to pay this pay period,
 * going by what each has available in `budget` (this month's) and, for bills
 * after this month, in `later` (see `billsDue`).
 */
export function billsAtRisk(
  budget: BudgetMonth,
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  period: PayPeriod,
  today: IsoDate,
  later: BudgetMonth = budget,
): BillAtRisk[] {
  const lines = new Map(linesOf(budget).map((line) => [line.id, line]));
  const risks: BillAtRisk[] = [];
  for (const { categoryId, needed, payments } of billsDue(budget, recurring, matches, period, today, later)) {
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

/** Puts payments in date order, and those on the same day by name. */
export const soonestFirst = (a: Pick<ExpectedPayment, 'date' | 'name'>, b: Pick<ExpectedPayment, 'date' | 'name'>) =>
  a.date.localeCompare(b.date) || a.name.localeCompare(b.name);

/**
 * Scheduled payments, in or out, due from `from` to `to` (the next week,
 * unless told otherwise) and not yet seen, by date. When that takes in
 * today, ones whose date has passed without a matching transaction come
 * first (up to a month back, and not from before a schedule starts or
 * matches from). A payment leaves the list once a transaction matches it,
 * or you dismiss it.
 */
export function upcomingPayments(
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  today: IsoDate,
  { from, to }: { from: IsoDate; to: IsoDate } = { from: today, to: addDays(today, UPCOMING_DAYS) },
): ExpectedPayment[] {
  const start = from <= today ? addDays(today, -OVERDUE_DAYS) : from;
  const upcoming: ExpectedPayment[] = [];
  for (const schedule of recurring) {
    const paid = matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
    for (const payment of unpaidPayments(schedule, paid, start, to)) {
      upcoming.push(expectedPayment(schedule, payment, today));
    }
  }
  return upcoming.sort(soonestFirst);
}

/** What the home page shows, besides account balances. */
export interface Dashboard {
  period: PayPeriod;
  billsAtRisk: BillAtRisk[];
  /** Every category's bills still to pay this pay period, whether it can cover them or not. */
  billsDue: BillsDue[];
  /** Scheduled payments due in the next week, and ones that are overdue. */
  upcoming: ExpectedPayment[];
  /** On-budget transactions this month, then pending card payments, with no category yet; oldest first. */
  toCategorise: ToCategorise[];
  /**
   * The last few transactions in any account, pending card payments among them, and any older ones with no
   * category yet; newest first. Transfers are left out.
   */
  recent: RecentTransaction[];
  /** The month those to categorise are in ("YYYY-MM"). */
  month: string;
}

/** How many of the latest transactions the home page lists, besides older ones with no category. */
export const RECENT_COUNT = 7;

/** A transaction, or a card payment the bank hasn't settled yet. */
export type RecentTransaction = Transaction | PendingTransaction;

/** Whether it's a card payment the bank hasn't settled yet. */
export const isPending = (item: RecentTransaction): item is PendingTransaction => 'importId' in item;

/** What picks one out from the rest: see `ToCategorise.key`. */
export const recentKey = (item: RecentTransaction) => (isPending(item) ? `pending:${item.accountId}:${item.importId}` : item.id);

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
