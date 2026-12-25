import type { BudgetInput } from '../budget/index.ts';
import { groupBy } from '../collections.ts';
import { sum } from '../money.ts';
import { payDaysAfter } from './horizon.ts';
import { overfunded } from './overfunded.ts';
import { AutoBudgetPlan } from './plan.ts';
import type { AutoBudgetInput, AutoBudgetResult, AutoBudgetStep } from './types.ts';

export { periodMonth } from './horizon.ts';
export { newlyOverfunded } from './overfunded.ts';
export type * from './types.ts';

/** What the steps come to for each category in each month. */
function totalsByMonthAndCategory(steps: readonly AutoBudgetStep[]): AutoBudgetResult['assignments'] {
  const byMonthAndCategory = groupBy(steps, ({ month, categoryId }) => `${month}|${categoryId}`);
  return [...byMonthAndCategory.values()].map((same) => {
    const { month, categoryId } = same[0] as AutoBudgetStep;
    return { month, categoryId, amount: sum(same.map((step) => step.amount)) };
  });
}

/**
 * Assigns Ready to Assign to categories. First it takes back what overfunded
 * categories can spare this month (see `overfunded`). Next it covers any category that's
 * overspent this month, top to bottom, so the overspending doesn't come out of
 * next month's Ready to Assign. That money is assigned to the category this
 * month, so it counts towards the month's target. Then one pay period at a
 * time:
 *
 * 1. From today until the day before the next pay day, each unpaid scheduled
 *    payment gets enough in its category to cover it, day by day. Late ones,
 *    by up to a month, come first, as they still have to be paid.
 * 2. Then the targets of the period's calendar month, and of any month
 *    before it not yet planned (targets can change from month to month):
 *    a. From the start of the month, each time a target falls due, in date
 *       order (and top to bottom on the same day). A weekly target is funded
 *       a week at a time, so one category doesn't take the whole month's
 *       share before the others get their first week.
 *    b. Then, top to bottom, targets that come round less than monthly (or
 *       don't repeat) get this month's share of what they need.
 *    Money assigned to a category in the month counts towards its target, so
 *    a month's scheduled payments stand in for it when they come to more:
 *    £10 of payments and a £20 target add another £10. A refill target also
 *    counts what was left over from last month. For months still to come,
 *    leftover money mostly doesn't count in a category with a target (see
 *    `leftoverCounts`): each month gets money of its own. One without a
 *    target is only topped up to what its payments need, so anything it has
 *    that this month's don't need goes towards the next's. A target snoozed in the month
 *    gets nothing, though the category's scheduled payments are still funded.
 *    c. Then, when the period runs into the next month, that month's targets
 *       that come round at least monthly, each time they fall due before the
 *       next pay day. The rest of that month's wait for the next period, but
 *       these would be due before its pay came.
 * 3. Then the next pay period, from that pay day, and so on until the money
 *    runs out.
 *
 * Money taken out of a month still to come, by resetting it say, is only there
 * from that month on. So Ready to Assign doesn't show it yet, but it's shared
 * out too, to that month and the ones after it: otherwise it would turn up in
 * Ready to Assign once this month's money had been assigned. What was taken
 * out of a category that way is put back before the month's payments and
 * targets: all of it with a target, as what was saved up for it would
 * otherwise pay for them, and enough to have nothing without one.
 *
 * Without a salary, there is just one period, to the end of this month.
 */
export function autoBudget(input: AutoBudgetInput): AutoBudgetResult {
  const payDays = payDaysAfter(input.schedules, input.today);
  // Take back what overfunded categories can spare, then plan as if it had never been assigned.
  const takenBack = overfunded(input, payDays[0]);
  const budget: BudgetInput = { ...input.budget, assignments: [...input.budget.assignments, ...takenBack] };
  const plan = new AutoBudgetPlan(input, budget);
  plan.coverOverspending();
  plan.fundPayPeriods(payDays);

  const steps = [...takenBack, ...plan.steps];
  return {
    assignments: totalsByMonthAndCategory(steps).filter((entry) => entry.amount !== 0),
    steps: steps.filter((step) => step.amount !== 0),
    periods: plan.periods,
    freed: takenBack.reduce((total, step) => total - step.amount, 0),
    available: plan.opening,
    assigned: plan.assigned,
    left: plan.unassigned.leastLeft(),
  };
}
