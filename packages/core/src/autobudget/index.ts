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

function totalsByMonthAndCategory(steps: readonly AutoBudgetStep[]): AutoBudgetResult['assignments'] {
  const byMonthAndCategory = groupBy(steps, ({ month, categoryId }) => `${month}|${categoryId}`);
  return Array.from(byMonthAndCategory.values(), (same) => {
    const { month, categoryId } = same[0] as AutoBudgetStep;
    return { month, categoryId, amount: sum(same.map((step) => step.amount)) };
  });
}

export function autoBudget(input: AutoBudgetInput): AutoBudgetResult {
  const payDays = payDaysAfter(input.schedules, input.today);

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
