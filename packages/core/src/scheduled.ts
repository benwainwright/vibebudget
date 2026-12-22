import { billsAtRisk, type PayPeriod } from './dashboard.ts';
import { addDays, isPaid, TOLERANCE_DAYS, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addMonths, monthOf, type IsoDate } from './month.ts';
import { payments, shares } from './payments.ts';
import type { BudgetCategoryLine, BudgetMonth, ScheduledPayment } from './types.ts';

/** What settles a payment of a schedule: a transaction recognised as it, or you dismissing it. */
export interface ScheduleMatch {
  recurringId: string | null;
  /** The transaction's date or, when you matched or dismissed the payment yourself, the date it was due. */
  date: IsoDate;
  /** True when no transaction paid it: you said it isn't coming. */
  dismissed?: boolean;
}

/** How much more than `available` the payments still to come need; 0 when it's enough. */
export function billsShort(scheduled: readonly ScheduledPayment[], available: Minor): Minor {
  const toPay = scheduled.reduce(
    (sum, payment) =>
      (payment.status === 'due' || payment.status === 'late') && (payment.amount ?? 0) < 0 ? sum - (payment.amount as Minor) : sum,
    0,
  );
  return toPay > 0 ? Math.max(0, toPay - available) : 0;
}

/**
 * Shows each category's scheduled payments for the budget's month, whether
 * each has been seen, and how much the category is short of covering the
 * ones still to come. In the current month, with a pay `period`, only the
 * bills before the next pay day count, as the home page counts them: later
 * ones can come out of the next pay.
 */
export function withScheduled(
  budget: BudgetMonth,
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  today: IsoDate,
  period?: PayPeriod,
): BudgetMonth {
  const from = `${budget.month}-01`;
  const past = budget.month < monthOf(today);
  const to = addDays(`${addMonths(budget.month, 1)}-01`, -1);
  const byCategory = new Map<string, ScheduledPayment[]>();
  for (const schedule of recurring) {
    const own = matches.filter((match) => match.recurringId === schedule.id);
    const paid = own.filter((match) => !match.dismissed).map((match) => match.date);
    const dismissed = own.filter((match) => match.dismissed).map((match) => match.date);
    for (const payment of payments(schedule, from, to)) {
      const { date } = payment;
      const status = isPaid(schedule, date, paid)
        ? 'paid'
        : isPaid(schedule, date, dismissed)
          ? 'dismissed'
          : addDays(date, TOLERANCE_DAYS[schedule.frequency]) < today
            ? 'late'
            : 'due';
      for (const { categoryId, amount } of shares(schedule, payment)) {
        if (categoryId === null) continue;
        const list = byCategory.get(categoryId) ?? [];
        list.push({ recurringId: schedule.id, name: schedule.name, date, amount, status });
        byCategory.set(categoryId, list);
      }
    }
  }
  const thisPeriod =
    period && budget.month === monthOf(today)
      ? new Map(billsAtRisk(budget, recurring, matches, period, today).map((risk) => [risk.categoryId, risk.short]))
      : null;
  const line = (category: BudgetCategoryLine): BudgetCategoryLine => {
    const scheduled = (byCategory.get(category.id) ?? []).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
    // A month that's over has nothing still to come, whatever was never seen.
    const short = past ? 0 : thisPeriod ? (thisPeriod.get(category.id) ?? 0) : billsShort(scheduled, category.available);
    return { ...category, scheduled, billsShort: short };
  };
  return { ...budget, groups: budget.groups.map((group) => ({ ...group, categories: group.categories.map(line) })) };
}
