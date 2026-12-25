import { toleranceDays, type RecurringTransaction } from './matching.ts';
import { linesOf } from './budget/index.ts';
import { groupBy } from './collections.ts';
import type { Minor } from './money.ts';
import { addDays, lastDayOf, monthOf, type IsoDate } from './month.ts';
import { expectedPayment, payDays, payments, shares, unpaidPayments } from './payments.ts';
import type { ScheduleMatch } from './scheduled.ts';
import type { BudgetMonth, ExpectedPayment, PendingTransaction, ScheduledPayment, Transaction } from './types.ts';

const PAY_LOOKAROUND_DAYS = 62;

export interface PayPeriod {
  from: IsoDate;
  to: IsoDate;
  fromPay: boolean;
}

export function payPeriod(recurring: readonly RecurringTransaction[], today: IsoDate): PayPeriod {
  const [next] = payDays(recurring, addDays(today, 1), addDays(today, PAY_LOOKAROUND_DAYS));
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

export interface BillAtRisk {
  categoryId: string;
  name: string;
  available: Minor;
  needed: Minor;
  short: Minor;
  payments: ScheduledPayment[];
}

export interface BillsDue {
  categoryId: string;
  needed: Minor;
  payments: ScheduledPayment[];
}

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
    const own = (availableLater.get(categoryId) as Minor) - Math.max(available.get(categoryId) as Minor, 0);
    const sorted = bills.map(({ categoryId: _, ...bill }) => bill).sort(soonestFirst);
    const payments = fromThisMonth(sorted, lastDayOf(monthOf(today)), own);
    if (payments.length === 0) return [];
    return [{ categoryId, needed: payments.reduce((total, payment) => total - (payment.amount as Minor), 0), payments }];
  });
}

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

export const UPCOMING_DAYS = 7;
export const OVERDUE_DAYS = 31;

export const soonestFirst = (a: Pick<ExpectedPayment, 'date' | 'name'>, b: Pick<ExpectedPayment, 'date' | 'name'>) =>
  a.date.localeCompare(b.date) || a.name.localeCompare(b.name);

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

export interface Dashboard {
  period: PayPeriod;
  billsAtRisk: BillAtRisk[];
  billsDue: BillsDue[];
  upcoming: ExpectedPayment[];
  toCategorise: ToCategorise[];
  recent: RecentTransaction[];
  month: string;
}

export const RECENT_COUNT = 7;

export type RecentTransaction = Transaction | PendingTransaction;

export const isPending = (item: RecentTransaction): item is PendingTransaction => 'importId' in item;

export const recentKey = (item: RecentTransaction) => (isPending(item) ? `pending:${item.accountId}:${item.importId}` : item.id);

export interface ToCategorise {
  key: string;
  accountId: string;
  importId: string | null;
  date: IsoDate;
  amount: Minor;
  payee: string;
  memo: string;
}
