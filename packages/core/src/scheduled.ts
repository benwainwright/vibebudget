import { addDays, isPaid, occurrences, TOLERANCE_DAYS, type RecurringTransaction } from './matching.ts';
import type { Minor } from './money.ts';
import { addMonths, monthOf, type IsoDate } from './month.ts';
import type { BudgetCategoryLine, BudgetMonth, ScheduledPayment } from './types.ts';

/** A transaction recognised as a payment of a schedule. */
export interface ScheduleMatch {
  recurringId: string | null;
  date: IsoDate;
}

/** How much more than `available` the payments still to come need; 0 when it's enough. */
export function billsShort(scheduled: readonly ScheduledPayment[], available: Minor): Minor {
  const toPay = scheduled.reduce(
    (sum, payment) => (payment.status !== 'paid' && (payment.amount ?? 0) < 0 ? sum - (payment.amount as Minor) : sum),
    0,
  );
  return toPay > 0 ? Math.max(0, toPay - available) : 0;
}

/**
 * Shows each category's scheduled payments for the budget's month, whether
 * each has been seen, and how much the category is short of covering the
 * ones still to come.
 */
export function withScheduled(
  budget: BudgetMonth,
  recurring: readonly RecurringTransaction[],
  matches: readonly ScheduleMatch[],
  today: IsoDate,
): BudgetMonth {
  const from = `${budget.month}-01`;
  const past = budget.month < monthOf(today);
  const to = addDays(`${addMonths(budget.month, 1)}-01`, -1);
  const byCategory = new Map<string, ScheduledPayment[]>();
  for (const schedule of recurring) {
    if (schedule.categoryId === null) continue;
    const paid = matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);
    for (const date of occurrences(schedule, from, to)) {
      const status = isPaid(schedule, date, paid) ? 'paid' : addDays(date, TOLERANCE_DAYS[schedule.frequency]) < today ? 'late' : 'due';
      const list = byCategory.get(schedule.categoryId) ?? [];
      list.push({ recurringId: schedule.id, name: schedule.name, date, amount: schedule.amount, status });
      byCategory.set(schedule.categoryId, list);
    }
  }
  const line = (category: BudgetCategoryLine): BudgetCategoryLine => {
    const scheduled = (byCategory.get(category.id) ?? []).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
    // A month that's over has nothing still to come, whatever was never seen.
    return { ...category, scheduled, billsShort: past ? 0 : billsShort(scheduled, category.available) };
  };
  return { ...budget, groups: budget.groups.map((group) => ({ ...group, categories: group.categories.map(line) })) };
}
