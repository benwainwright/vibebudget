import { sumByMonthAndCategory } from '#src/budget/sum-assignments.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { getMonthOf } from '#src/month.ts';
import { payDaysAfter } from './horizon.ts';
import { listOverfunded } from './overfunded.ts';
import { AutoBudgetPlan } from './plan.ts';
import { computeTakenOutAhead } from './taken-out-ahead.ts';
import type { AutoBudgetInput, AutoBudgetResult } from './types.ts';

export function computeAutoBudget(input: AutoBudgetInput): AutoBudgetResult {
  const payDays = payDaysAfter(input.schedules, input.today);

  const takenBack = listOverfunded(input, payDays[0]);
  const budget: BudgetInput = { ...input.budget, assignments: [...input.budget.assignments, ...takenBack] };
  const plan = new AutoBudgetPlan(input, budget);
  plan.coverOverspending();
  plan.fundPayPeriods(payDays);

  const steps = [...takenBack, ...plan.steps];
  const month = getMonthOf(input.today);
  const after = { ...budget, assignments: [...budget.assignments, ...plan.steps] };
  const putBack = computeTakenOutAhead(budget, month) - computeTakenOutAhead(after, month);
  return {
    assignments: sumByMonthAndCategory(steps).filter((entry) => entry.amount !== 0),
    steps: steps.filter((step) => step.amount !== 0),
    periods: plan.periods,
    freed: takenBack.reduce((total, step) => total - step.amount, 0),
    putBack,
    available: plan.opening - putBack,
    assigned: plan.assigned - putBack,
    left: plan.unassigned.computeLeastLeft(),
  };
}
