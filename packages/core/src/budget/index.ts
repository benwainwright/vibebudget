import { sum, type Minor } from '../money.ts';
import type { Month } from '../month.ts';
import type { BudgetCategoryLine, BudgetGroupLine, BudgetMonth, CategoryGroup } from '../types.ts';
import { balancesIn } from './balances.ts';
import { categoryLine, type MonthView } from './category-line.ts';
import { Ledger } from './ledger.ts';
import type { BudgetInput } from './types.ts';

export { isSnoozed, targetIn } from './target-in.ts';
export type { BudgetInput } from './types.ts';

type Totals = Record<'assigned' | 'activity' | 'available', Minor>;

const totalsOf = (lines: readonly Totals[]): Totals => ({
  assigned: sum(lines.map((line) => line.assigned)),
  activity: sum(lines.map((line) => line.activity)),
  available: sum(lines.map((line) => line.available)),
});

const inSavedOrder = (a: { sortOrder: number; name: string }, b: { sortOrder: number; name: string }) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

function groupLine(view: MonthView, { id, name }: CategoryGroup): BudgetGroupLine {
  const categories = view.input.categories
    .filter((category) => category.groupId === id)
    .sort(inSavedOrder)
    .map((category) => categoryLine(view, category));
  return { id, name, ...totalsOf(categories), categories };
}

/** Every category a budget month shows, in order, whatever its group. */
export const linesOf = (budget: Pick<BudgetMonth, 'groups'>): BudgetCategoryLine[] => budget.groups.flatMap((group) => group.categories);

/**
 * Envelope ("give every pound a job") budget maths, following the same rules
 * as YNAB:
 *
 * - Income goes into Ready to Assign. You assign it to categories each month.
 * - A category's available balance is what rolled over from last month plus
 *   what you assigned this month plus this month's activity (spending).
 * - A positive available balance rolls over to the next month.
 * - A negative available balance (overspending) does not roll over: the
 *   category resets to zero and the overspend is taken out of the next
 *   month's Ready to Assign.
 * - Ready to Assign for a month is the income received up to the end of that
 *   month, minus everything assigned up to then, minus earlier overspending.
 *   Transactions without a category count against it until they get one, so
 *   it never shows money that has already gone.
 *   It also never shows more than you could assign without making a later
 *   month negative, so money assigned in a future month is accounted for.
 *   Overspending in this month or later isn't: it only comes out of the month
 *   after it, and can still be covered until then.
 *
 * `current` is the month today is in, for a later `month`: what's left over
 * by then may not count towards its targets (see `leftoverCounts`).
 */
export function computeBudget(input: BudgetInput, month: Month, current: Month = month): BudgetMonth {
  const ledger = new Ledger(input, month);
  const balances = balancesIn(ledger, month, current);
  const view: MonthView = { input, month, current, ledger, balances };
  const groups = [...input.groups].sort(inSavedOrder).map((group) => groupLine(view, group));
  return {
    month,
    readyToAssign: balances.readyToAssign,
    income: ledger.incomeIn(month),
    ...totalsOf(groups),
    overspentLastMonth: balances.overspentLastMonth,
    uncategorised: ledger.uncategorisedIn(month),
    groups,
  };
}
