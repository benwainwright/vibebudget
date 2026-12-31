import { listBillsAtRisk, compareSoonestFirst, type PayPeriod } from './dashboard.ts';
import { isPaid, computeToleranceDays, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addDays, getLastDayOf, getMonthOf, type IsoDate, type Month } from './month.ts';
import { sumOwedBefore, listPayments, listShares, startOf } from './payments.ts';
import { groupBy } from './collections.ts';
import type { BudgetCategoryLine, BudgetMonth, ScheduledPayment } from './types.ts';

export interface ScheduleMatch {
  recurringId: string | null;
  date: IsoDate;
  dismissed?: boolean;
}

interface BillsShortInput {
  scheduled: readonly ScheduledPayment[];
  available: Minor;
  until?: IsoDate | undefined;
}

export function computeBillsShort({ scheduled, available, until }: BillsShortInput): Minor {
  const toPay = scheduled
    .filter(({ status, date }) => (status === 'due' || status === 'late') && (until === undefined || date <= until))
    .reduce((total, payment) => total + Math.max(-(payment.amount ?? 0), 0), 0);
  return toPay > 0 ? Math.max(0, toPay - available) : 0;
}

const listMatchesOf = (matches: readonly ScheduleMatch[], scheduleId: string) =>
  matches.filter((match) => match.recurringId === scheduleId);

interface PaymentStatusInput {
  schedule: RecurringTransaction;
  date: IsoDate;
  matches: readonly ScheduleMatch[];
  today: IsoDate;
}

function getPaymentStatus({ schedule, date, matches, today }: PaymentStatusInput): ScheduledPayment['status'] {
  const listDatesOf = (isDismissed: boolean) =>
    matches.filter((match) => Boolean(match.dismissed) === isDismissed).map((match) => match.date);
  if (isPaid({ schedule, due: date, paid: listDatesOf(false) })) {
    return 'paid';
  }
  if (isPaid({ schedule, due: date, paid: listDatesOf(true) })) {
    return 'dismissed';
  }
  return addDays(date, computeToleranceDays(schedule.frequency)) < today ? 'late' : 'due';
}

type CategoryPayment = ScheduledPayment & { categoryId: string };

interface CategoryPaymentsInput {
  schedule: RecurringTransaction;
  matches: readonly ScheduleMatch[];
  month: Month;
  today: IsoDate;
}

function listCategoryPayments({ schedule, matches, month, today }: CategoryPaymentsInput): CategoryPayment[] {
  const own = listMatchesOf(matches, schedule.id);
  const start = startOf(schedule);
  return listPayments({ schedule, from: `${month}-01`, to: getLastDayOf(month) }).flatMap((payment): CategoryPayment[] => {
    const { date } = payment;
    const status = getPaymentStatus({ schedule, date, matches: own, today });

    return status !== 'paid' && status !== 'dismissed' && payment.due < start
      ? []
      : listShares(schedule, payment).flatMap(({ categoryId, amount }) =>
          categoryId === null ? [] : { categoryId, recurringId: schedule.id, name: schedule.name, date, amount, status },
        );
  });
}

interface ShortThisPeriodInput {
  budget: BudgetMonth;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  today: IsoDate;
  period: PayPeriod;
}

function computeShortThisPeriod({ budget, recurring, matches, today, period }: ShortThisPeriodInput): Map<string, Minor> {
  const monthEnd = getLastDayOf(budget.month);
  const withinMonth = { ...period, to: period.to < monthEnd ? period.to : monthEnd };
  return new Map(listBillsAtRisk({ budget, recurring, matches, period: withinMonth, today }).map((risk) => [risk.categoryId, risk.short]));
}

interface OwedBeforeMonthInput {
  month: Month;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  today: IsoDate;
}

function sumOwedBeforeMonth({ month, recurring, matches, today }: OwedBeforeMonthInput): Map<string, Minor> {
  return month <= getMonthOf(today)
    ? new Map<string, Minor>()
    : sumOwedBefore({
        day: `${month}-01`,
        schedules: recurring,
        paidBy: (id) => listMatchesOf(matches, id).map((match) => match.date),
        today,
      });
}

interface LineWithScheduledInput {
  category: BudgetCategoryLine;
  scheduled: ScheduledPayment[];
  earlier: Minor;
  short: Minor;
}

function addScheduledToLine({ category, scheduled, earlier, short }: LineWithScheduledInput): BudgetCategoryLine {
  const leftover = Math.max(category.available - category.assigned - category.activity, 0);
  return {
    ...category,
    ...(!category.targetRule && { leftoverNotCounted: Math.min(earlier, leftover) }),
    owedBefore: earlier,
    scheduled,
    billsShort: short,
  };
}

interface WithScheduledInput {
  budget: BudgetMonth;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  today: IsoDate;
  period?: PayPeriod;
}

export function withScheduled({ budget, recurring, matches, today, period }: WithScheduledInput): BudgetMonth {
  const { month } = budget;
  const due = recurring.flatMap((schedule) => listCategoryPayments({ schedule, matches, month, today })).toSorted(compareSoonestFirst);
  const byCategory = groupBy(due, (payment) => payment.categoryId);
  const isThisMonth = month === getMonthOf(today);
  const thisPeriod = period && isThisMonth ? computeShortThisPeriod({ budget, recurring, matches, today, period }) : null;
  const owed = sumOwedBeforeMonth({ month, recurring, matches, today });
  const withPayments = (category: BudgetCategoryLine): BudgetCategoryLine => {
    const scheduled = (byCategory.get(category.id) ?? []).map(({ categoryId: _categoryId, ...payment }) => payment);
    const earlier = owed.get(category.id) ?? 0;
    const short = thisPeriod
      ? (thisPeriod.get(category.id) ?? 0)
      : computeBillsShort({ scheduled, available: category.available - earlier, until: period?.to });

    return addScheduledToLine({ category, scheduled, earlier, short: month < getMonthOf(today) ? 0 : short });
  };
  const groups = budget.groups.map((group) => ({ ...group, categories: group.categories.map((category) => withPayments(category)) }));
  return { ...budget, ...(period && { billsUntil: period.to }), groups };
}
