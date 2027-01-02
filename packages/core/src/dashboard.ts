import { requirePresent } from './lookup.ts';
import { computeFirstDifference } from '#src/collections.ts';
import { hasText } from '#src/text.ts';
import { computeToleranceDays, type RecurringTransaction } from './matching.ts';
import { listLinesOf } from './budget/compute-budget.ts';
import { groupBy } from './collections.ts';
import type { Minor } from './money.ts';
import { addDays, getLastDayOf, getMonthOf, type IsoDate } from './month.ts';
import { buildExpectedPayment, payDays, listShares, listUnpaidPayments } from './payments.ts';
import type { ScheduleMatch } from './scheduled.ts';
import type { BudgetMonth, ExpectedPayment, ScheduledPayment, Transaction } from './types.ts';

const PAY_LOOKAROUND_DAYS = 62;

export interface PayPeriod {
  from: IsoDate;
  to: IsoDate;
  fromPay: boolean;
}

export function payPeriod(recurring: readonly RecurringTransaction[], today: IsoDate): PayPeriod {
  const [next] = payDays({ schedules: recurring, from: addDays(today, 1), to: addDays(today, PAY_LOOKAROUND_DAYS) });

  const last = payDays({ schedules: recurring, from: addDays(today, -PAY_LOOKAROUND_DAYS), to: today }).at(-1);
  const month = getMonthOf(today);
  return {
    from: last ?? `${month}-01`,
    to: hasText(next) ? addDays(next, -1) : getLastDayOf(month),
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

function listFromThisMonth({ bills, monthEnd, own }: FromThisMonthInput): ScheduledPayment[] {
  let left = Math.max(own, 0);
  return bills
    .map((bill) => {
      const cost = -requirePresent(bill.amount);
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

function listUnpaidBills({ schedule, matches, period, today }: UnpaidBillsInput): CategoryBill[] {
  const paid = matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
  return listUnpaidPayments({ schedule, paid, from: period.from, to: period.to }).flatMap((payment) => {
    const { date } = payment;
    const status = addDays(date, computeToleranceDays(schedule.frequency)) < today ? 'late' : 'due';
    return listShares(schedule, payment).flatMap(({ categoryId, amount }): CategoryBill[] =>
      categoryId === null || amount === null || amount >= 0
        ? []
        : [{ categoryId, recurringId: schedule.id, name: schedule.name, date, amount, status }],
    );
  });
}

const mapAvailableByCategory = (budget: BudgetMonth) => new Map(listLinesOf(budget).map((line) => [line.id, line.available]));

interface BillsDueInput {
  budget: BudgetMonth;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  period: PayPeriod;
  today: IsoDate;
  later?: BudgetMonth;
}

export function listBillsDue({ budget, recurring, matches, period, today, later = budget }: BillsDueInput): BillsDue[] {
  const available = mapAvailableByCategory(budget);
  const availableLater = mapAvailableByCategory(later);
  const unpaid = recurring
    .flatMap((schedule) => listUnpaidBills({ schedule, matches, period, today }))
    .filter((bill) => available.has(bill.categoryId));
  return [...groupBy(unpaid, (bill) => bill.categoryId)].flatMap(([categoryId, bills]) => {
    const own = requirePresent(availableLater.get(categoryId)) - Math.max(requirePresent(available.get(categoryId)), 0);
    const sorted = bills.map(({ categoryId: _categoryId, ...bill }) => bill).toSorted(compareSoonestFirst);
    const payments = listFromThisMonth({ bills: sorted, monthEnd: getLastDayOf(getMonthOf(today)), own });
    return payments.length === 0
      ? []
      : { categoryId, needed: payments.reduce((total, payment) => total - requirePresent(payment.amount), 0), payments };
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

export function listBillsAtRisk({ budget, recurring, matches, period, today, later = budget }: BillsAtRiskInput): BillAtRisk[] {
  const lines = new Map(listLinesOf(budget).map((line) => [line.id, line]));
  const risks: BillAtRisk[] = [];
  const due = listBillsDue({ budget, recurring, matches, period, today, later });
  for (const { categoryId, needed, payments } of due) {
    const line = requirePresent(lines.get(categoryId));
    const short = needed - Math.max(0, line.available);
    if (short <= 0) {
      continue;
    }
    risks.push({ categoryId, name: line.name, available: line.available, needed, short, payments });
  }
  return risks.toSorted((first, second) =>
    computeFirstDifference(
      requirePresent(first.payments[0]).date.localeCompare(requirePresent(second.payments[0]).date),
      first.name.localeCompare(second.name),
    ),
  );
}

export const UPCOMING_DAYS = 7;

export const OVERDUE_DAYS = 31;

export const compareSoonestFirst = (first: Pick<ExpectedPayment, 'date' | 'name'>, second: Pick<ExpectedPayment, 'date' | 'name'>) =>
  computeFirstDifference(first.date.localeCompare(second.date), first.name.localeCompare(second.name));

interface UpcomingPaymentsInput {
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  today: IsoDate;
  from?: IsoDate;
  to?: IsoDate;
}

export function listUpcomingPayments({
  recurring,
  matches,
  today,
  from = today,
  to = addDays(today, UPCOMING_DAYS),
}: UpcomingPaymentsInput): ExpectedPayment[] {
  const start = from <= today ? addDays(today, -OVERDUE_DAYS) : from;
  const upcoming: ExpectedPayment[] = [];
  for (const schedule of recurring) {
    const paid = matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
    const unpaid = listUnpaidPayments({ schedule, paid, from: start, to });
    for (const payment of unpaid) {
      upcoming.push(buildExpectedPayment({ schedule, payment, today }));
    }
  }
  return upcoming.toSorted(compareSoonestFirst);
}

export interface CategoryPace {
  categoryId: string;
  name: string;
  left: Minor;
  isAfterBills: boolean;
  perDay: Minor;
  short: Minor;
  runsOutOn: IsoDate | null;
}

export interface Dashboard {
  period: PayPeriod;
  billsAtRisk: BillAtRisk[];
  billsDue: BillsDue[];
  paces?: CategoryPace[];
  upcoming: ExpectedPayment[];
  toCategorise: ToCategorise[];
  recent: Transaction[];
  month: string;
}

export const RECENT_COUNT = 7;

export interface ToCategorise {
  key: string;
  accountId: string;
  pending: boolean;
  date: IsoDate;
  amount: Minor;
  payee: string;
  memo: string;
}
