import { billsAtRisk, soonestFirst, type PayPeriod } from './dashboard.ts';
import { isPaid, toleranceDays, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addDays, lastDayOf, monthOf, type IsoDate, type Month } from './month.ts';
import { owedBefore, payments, shares, startOf } from './payments.ts';
import { groupBy } from './collections.ts';
import type { BudgetCategoryLine, BudgetMonth, ScheduledPayment } from './types.ts';

/** What settles a payment of a schedule: a transaction recognised as it, or you dismissing it. */
export interface ScheduleMatch {
  recurringId: string | null;
  /** The transaction's date or, when you matched or dismissed the payment yourself, the date it was due. */
  date: IsoDate;
  /** True when no transaction paid it: you said it isn't coming. */
  dismissed?: boolean;
}

/** How much more than `available` the payments still to come, up to `until` if given, need; 0 when it's enough. */
export function billsShort(scheduled: readonly ScheduledPayment[], available: Minor, until?: IsoDate): Minor {
  const toPay = scheduled
    .filter(({ status, date }) => (status === 'due' || status === 'late') && (until === undefined || date <= until))
    .reduce((total, payment) => total + Math.max(-(payment.amount ?? 0), 0), 0);
  return toPay > 0 ? Math.max(0, toPay - available) : 0;
}

/** The dates of the transactions and payments settled by hand that belong to a schedule. */
const matchesOf = (matches: readonly ScheduleMatch[], scheduleId: string) => matches.filter((match) => match.recurringId === scheduleId);

function paymentStatus(
  schedule: RecurringTransaction,
  date: IsoDate,
  matches: readonly ScheduleMatch[],
  today: IsoDate,
): ScheduledPayment['status'] {
  const datesOf = (dismissed: boolean) => matches.filter((match) => Boolean(match.dismissed) === dismissed).map((match) => match.date);
  if (isPaid(schedule, date, datesOf(false))) return 'paid';
  if (isPaid(schedule, date, datesOf(true))) return 'dismissed';
  return addDays(date, toleranceDays(schedule.frequency)) < today ? 'late' : 'due';
}

type CategoryPayment = ScheduledPayment & { categoryId: string };

/** What a schedule's payments in a month give or take from each category, and whether each has been seen. */
function categoryPayments(
  schedule: RecurringTransaction,
  matches: readonly ScheduleMatch[],
  month: Month,
  today: IsoDate,
): CategoryPayment[] {
  const own = matchesOf(matches, schedule.id);
  const start = startOf(schedule);
  return payments(schedule, `${month}-01`, lastDayOf(month)).flatMap((payment): CategoryPayment[] => {
    const { date } = payment;
    const status = paymentStatus(schedule, date, own, today);
    // Nothing is expected from before it starts, though one that came then still shows.
    if (payment.due < start && status !== 'paid' && status !== 'dismissed') return [];
    return shares(schedule, payment).flatMap(({ categoryId, amount }) =>
      categoryId === null ? [] : [{ categoryId, recurringId: schedule.id, name: schedule.name, date, amount, status }],
    );
  });
}

/** How much each category is short of the bills left this pay period, of those in this month. */
function shortThisPeriod(
  budget: BudgetMonth,
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  today: IsoDate,
  period: PayPeriod,
): Map<string, Minor> {
  const monthEnd = lastDayOf(budget.month);
  const withinMonth = { ...period, to: period.to < monthEnd ? period.to : monthEnd };
  return new Map(billsAtRisk(budget, recurring, matches, withinMonth, today).map((risk) => [risk.categoryId, risk.short]));
}

/** What each category still owes from before a month still to come. */
function owedBeforeMonth(
  month: Month,
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  today: IsoDate,
): Map<string, Minor> {
  if (month <= monthOf(today)) return new Map();
  return owedBefore(`${month}-01`, recurring, (id) => matchesOf(matches, id).map((match) => match.date), today);
}

function lineWithScheduled(category: BudgetCategoryLine, scheduled: ScheduledPayment[], earlier: Minor, short: Minor): BudgetCategoryLine {
  // What's left over goes on the payments before this month first.
  const leftover = Math.max(category.available - category.assigned - category.activity, 0);
  const leftoverNotCounted = category.targetRule ? category.leftoverNotCounted : Math.min(earlier, leftover);
  return { ...category, leftoverNotCounted, owedBefore: earlier, scheduled, billsShort: short };
}

/**
 * Shows each category's scheduled payments for the budget's month, whether
 * each has been seen, and how much the category is short of covering the
 * ones still to come. With a pay `period`, only the bills before the next
 * pay day count, whichever month is shown: later ones can come out of the
 * next pay. Each month only counts its own bills, as the next month's are
 * paid from the money assigned there; the current month also counts ones from
 * earlier in the pay period that are still unpaid. A month still to come has
 * this month's money in its total, so that has to cover what's still to be
 * paid before the month as well as its own bills.
 */
export function withScheduled(
  budget: BudgetMonth,
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  today: IsoDate,
  period?: PayPeriod,
): BudgetMonth {
  const { month } = budget;
  const due = recurring.flatMap((schedule) => categoryPayments(schedule, matches, month, today)).sort(soonestFirst);
  const byCategory = groupBy(due, (payment) => payment.categoryId);
  const isThisMonth = month === monthOf(today);
  const thisPeriod = period && isThisMonth ? shortThisPeriod(budget, recurring, matches, today, period) : null;
  const owed = owedBeforeMonth(month, recurring, matches, today);
  const withPayments = (category: BudgetCategoryLine): BudgetCategoryLine => {
    const scheduled = (byCategory.get(category.id) ?? []).map(({ categoryId: _, ...payment }) => payment);
    const earlier = owed.get(category.id) ?? 0;
    const short = thisPeriod ? (thisPeriod.get(category.id) ?? 0) : billsShort(scheduled, category.available - earlier, period?.to);
    // A month that's over has nothing still to come, whatever was never seen.
    return lineWithScheduled(category, scheduled, earlier, month < monthOf(today) ? 0 : short);
  };
  const groups = budget.groups.map((group) => ({ ...group, categories: group.categories.map(withPayments) }));
  return { ...budget, billsUntil: period?.to, groups };
}
