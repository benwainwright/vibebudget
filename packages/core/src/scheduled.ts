import { billsAtRisk, soonestFirst, type PayPeriod } from './dashboard.ts';
import { isPaid, toleranceDays, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addDays, lastDayOf, monthOf, type IsoDate, type Month } from './month.ts';
import { owedBefore, payments, shares, startOf } from './payments.ts';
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

export function billsShort({ scheduled, available, until }: BillsShortInput): Minor {
  const toPay = scheduled
    .filter(
      ({ status, date }) =>
        (status === 'due' || status === 'late') && (until === undefined || date <= until),
    )
    .reduce((total, payment) => total + Math.max(-(payment.amount ?? 0), 0), 0);
  return toPay > 0 ? Math.max(0, toPay - available) : 0;
}

const matchesOf = (matches: readonly ScheduleMatch[], scheduleId: string) =>
  matches.filter((match) => match.recurringId === scheduleId);

interface PaymentStatusInput {
  schedule: RecurringTransaction;
  date: IsoDate;
  matches: readonly ScheduleMatch[];
  today: IsoDate;
}

function paymentStatus({
  schedule,
  date,
  matches,
  today,
}: PaymentStatusInput): ScheduledPayment['status'] {
  const datesOf = (isDismissed: boolean) =>
    matches.filter((match) => Boolean(match.dismissed) === isDismissed).map((match) => match.date);
  if (isPaid({ schedule, due: date, paid: datesOf(false) })) {
    return 'paid';
  }
  if (isPaid({ schedule, due: date, paid: datesOf(true) })) {
    return 'dismissed';
  }
  return addDays(date, toleranceDays(schedule.frequency)) < today ? 'late' : 'due';
}

type CategoryPayment = ScheduledPayment & { categoryId: string };

interface CategoryPaymentsInput {
  schedule: RecurringTransaction;
  matches: readonly ScheduleMatch[];
  month: Month;
  today: IsoDate;
}

function categoryPayments({
  schedule,
  matches,
  month,
  today,
}: CategoryPaymentsInput): CategoryPayment[] {
  const own = matchesOf(matches, schedule.id);
  const start = startOf(schedule);
  return payments({ schedule, from: `${month}-01`, to: lastDayOf(month) }).flatMap(
    (payment): CategoryPayment[] => {
      const { date } = payment;
      const status = paymentStatus({ schedule, date, matches: own, today });

      return status !== 'paid' && status !== 'dismissed' && payment.due < start
        ? []
        : shares(schedule, payment).flatMap(({ categoryId, amount }) =>
            categoryId === null
              ? []
              : { categoryId, recurringId: schedule.id, name: schedule.name, date, amount, status },
          );
    },
  );
}

interface ShortThisPeriodInput {
  budget: BudgetMonth;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  today: IsoDate;
  period: PayPeriod;
}

function shortThisPeriod({
  budget,
  recurring,
  matches,
  today,
  period,
}: ShortThisPeriodInput): Map<string, Minor> {
  const monthEnd = lastDayOf(budget.month);
  const withinMonth = { ...period, to: period.to < monthEnd ? period.to : monthEnd };
  return new Map(
    billsAtRisk({ budget, recurring, matches, period: withinMonth, today }).map((risk) => [
      risk.categoryId,
      risk.short,
    ]),
  );
}

interface OwedBeforeMonthInput {
  month: Month;
  recurring: readonly RecurringTransaction[];
  matches: readonly ScheduleMatch[];
  today: IsoDate;
}

function owedBeforeMonth({
  month,
  recurring,
  matches,
  today,
}: OwedBeforeMonthInput): Map<string, Minor> {
  return month <= monthOf(today)
    ? new Map<string, Minor>()
    : owedBefore({
        day: `${month}-01`,
        schedules: recurring,
        paidBy: (id) => matchesOf(matches, id).map((match) => match.date),
        today,
      });
}

interface LineWithScheduledInput {
  category: BudgetCategoryLine;
  scheduled: ScheduledPayment[];
  earlier: Minor;
  short: Minor;
}

function lineWithScheduled({
  category,
  scheduled,
  earlier,
  short,
}: LineWithScheduledInput): BudgetCategoryLine {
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

export function withScheduled({
  budget,
  recurring,
  matches,
  today,
  period,
}: WithScheduledInput): BudgetMonth {
  const { month } = budget;
  const due = recurring
    .flatMap((schedule) => categoryPayments({ schedule, matches, month, today }))
    .toSorted(soonestFirst);
  const byCategory = groupBy(due, (payment) => payment.categoryId);
  const isThisMonth = month === monthOf(today);
  const thisPeriod =
    period && isThisMonth ? shortThisPeriod({ budget, recurring, matches, today, period }) : null;
  const owed = owedBeforeMonth({ month, recurring, matches, today });
  const withPayments = (category: BudgetCategoryLine): BudgetCategoryLine => {
    const scheduled = (byCategory.get(category.id) ?? []).map(
      ({ categoryId: _categoryId, ...payment }) => payment,
    );
    const earlier = owed.get(category.id) ?? 0;
    const short = thisPeriod
      ? (thisPeriod.get(category.id) ?? 0)
      : billsShort({ scheduled, available: category.available - earlier, until: period?.to });

    return lineWithScheduled({
      category,
      scheduled,
      earlier,
      short: month < monthOf(today) ? 0 : short,
    });
  };
  const groups = budget.groups.map((group) => ({
    ...group,
    categories: group.categories.map((category) => withPayments(category)),
  }));
  return { ...budget, ...(period && { billsUntil: period.to }), groups };
}
