import { required } from './lookup.ts';
import { firstDifference } from '#src/collections.ts';
import { hasText } from '#src/text.ts';
import { toleranceDays, type RecurringTransaction } from './matching.ts';
import { linesOf } from './budget/compute-budget.ts';
import { groupBy, inTextOrder } from './collections.ts';
import type { Minor } from './money.ts';
import { addDays, lastDayOf, monthOf, type IsoDate } from './month.ts';
import { expectedPayment, payDays, payments, shares, unpaidPayments } from './payments.ts';
import type { ScheduleMatch } from './scheduled.ts';
import type {
  BudgetMonth,
  ExpectedPayment,
  PendingTransaction,
  ScheduledPayment,
  Transaction,
} from './types.ts';

const PAY_LOOKAROUND_DAYS = 62;

export interface PayPeriod {
  from: IsoDate;
  to: IsoDate;
  fromPay: boolean;
}

export function payPeriod(recurring: readonly RecurringTransaction[], today: IsoDate): PayPeriod {
  const [next] = payDays({
    schedules: recurring,
    from: addDays(today, 1),
    to: addDays(today, PAY_LOOKAROUND_DAYS),
  });

  const last = recurring
    .filter((schedule) => schedule.isSalary)
    .flatMap((schedule) =>
      payments({ schedule, from: addDays(today, -PAY_LOOKAROUND_DAYS), to: today }),
    )
    .map((payment) => payment.date)
    .toSorted(inTextOrder)
    .pop();
  const month = monthOf(today);
  return {
    from: last ?? `${month}-01`,
    to: hasText(next) ? addDays(next, -1) : lastDayOf(month),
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

interface FromThisMonthInput {
  bills: readonly ScheduledPayment[];
  monthEnd: IsoDate;
  own: Minor;
}

function fromThisMonth({ bills, monthEnd, own }: FromThisMonthInput): ScheduledPayment[] {
  let left = Math.max(own, 0);
  return bills
    .map((bill) => {
      const cost = -required(bill.amount);
      const covered = bill.date <= monthEnd ? 0 : Math.min(cost, left);
      left -= covered;
      return { ...bill, amount: covered - cost };
    })
    .filter((bill) => bill.amount !== 0);
}

type CategoryBill = ScheduledPayment & { categoryId: string };

interface UnpaidBillsInput {
  schedule: RecurringTransaction;
  matches: readonly ScheduleMatch[];
  period: PayPeriod;
  today: IsoDate;
}

function unpaidBills({ schedule, matches, period, today }: UnpaidBillsInput): CategoryBill[] {
  const paid = matches
    .filter((match) => match.recurringId === schedule.id)
    .map((match) => match.date);
  return unpaidPayments({ schedule, paid, from: period.from, to: period.to }).flatMap((payment) => {
    const { date } = payment;
    const status = addDays(date, toleranceDays(schedule.frequency)) < today ? 'late' : 'due';
    return shares(schedule, payment).flatMap(({ categoryId, amount }): CategoryBill[] =>
      categoryId === null || amount === null || amount >= 0
        ? []
        : [{ categoryId, recurringId: schedule.id, name: schedule.name, date, amount, status }],
    );
  });
}

const availableByCategory = (budget: BudgetMonth) =>
  new Map(linesOf(budget).map((line) => [line.id, line.available]));

interface BillsDueInput {
  budget: BudgetMonth;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  period: PayPeriod;
  today: IsoDate;
  later?: BudgetMonth;
}

export function billsDue({
  budget,
  recurring,
  matches,
  period,
  today,
  later = budget,
}: BillsDueInput): BillsDue[] {
  const available = availableByCategory(budget);
  const availableLater = availableByCategory(later);
  const unpaid = recurring
    .flatMap((schedule) => unpaidBills({ schedule, matches, period, today }))
    .filter((bill) => available.has(bill.categoryId));
  return [...groupBy(unpaid, (bill) => bill.categoryId)].flatMap(([categoryId, bills]) => {
    const own =
      required(availableLater.get(categoryId)) - Math.max(required(available.get(categoryId)), 0);
    const sorted = bills.map(({ categoryId: _categoryId, ...bill }) => bill).toSorted(soonestFirst);
    const payments = fromThisMonth({ bills: sorted, monthEnd: lastDayOf(monthOf(today)), own });
    return payments.length === 0
      ? []
      : {
          categoryId,
          needed: payments.reduce((total, payment) => total - required(payment.amount), 0),
          payments,
        };
  });
}

interface BillsAtRiskInput {
  budget: BudgetMonth;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  period: PayPeriod;
  today: IsoDate;
  later?: BudgetMonth;
}

export function billsAtRisk({
  budget,
  recurring,
  matches,
  period,
  today,
  later = budget,
}: BillsAtRiskInput): BillAtRisk[] {
  const lines = new Map(linesOf(budget).map((line) => [line.id, line]));
  const risks: BillAtRisk[] = [];
  const due = billsDue({ budget, recurring, matches, period, today, later });
  for (const { categoryId, needed, payments } of due) {
    const line = required(lines.get(categoryId));
    const short = needed - Math.max(0, line.available);
    if (short <= 0) {
      continue;
    }
    risks.push({ categoryId, name: line.name, available: line.available, needed, short, payments });
  }
  return risks.toSorted((first, second) =>
    firstDifference(
      required(first.payments[0]).date.localeCompare(required(second.payments[0]).date),
      first.name.localeCompare(second.name),
    ),
  );
}

export const UPCOMING_DAYS = 7;

export const OVERDUE_DAYS = 31;

export const soonestFirst = (
  first: Pick<ExpectedPayment, 'date' | 'name'>,
  second: Pick<ExpectedPayment, 'date' | 'name'>,
) => firstDifference(first.date.localeCompare(second.date), first.name.localeCompare(second.name));

interface UpcomingPaymentsInput {
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  today: IsoDate;
  from?: IsoDate;
  to?: IsoDate;
}

export function upcomingPayments({
  recurring,
  matches,
  today,
  from = today,
  to = addDays(today, UPCOMING_DAYS),
}: UpcomingPaymentsInput): ExpectedPayment[] {
  const start = from <= today ? addDays(today, -OVERDUE_DAYS) : from;
  const upcoming: ExpectedPayment[] = [];
  for (const schedule of recurring) {
    const paid = matches
      .filter((match) => match.recurringId === schedule.id)
      .map((match) => match.date);
    const unpaid = unpaidPayments({ schedule, paid, from: start, to });
    for (const payment of unpaid) {
      upcoming.push(expectedPayment({ schedule, payment, today }));
    }
  }
  return upcoming.toSorted(soonestFirst);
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

export const isPending = (item: RecentTransaction): item is PendingTransaction =>
  'importId' in item;

export const recentKey = (item: RecentTransaction) =>
  isPending(item) ? `pending:${item.accountId}:${item.importId}` : item.id;

export interface ToCategorise {
  key: string;
  accountId: string;
  importId: string | null;
  date: IsoDate;
  amount: Minor;
  payee: string;
  memo: string;
}
