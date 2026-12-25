import { computeBudget, type BudgetInput } from '../budget/index.ts';
import { sum, type Minor } from '../money.ts';
import { addMonths, monthRange, type Month } from '../month.ts';
import type { BudgetCategoryLine } from '../types.ts';

export function readyToAssignOnceCovered(
  budget: BudgetInput,
  month: Month,
  readyToAssign: Minor,
  overspent: readonly BudgetCategoryLine[],
): Minor {
  if (overspent.length === 0) return readyToAssign;
  const cover = overspent.map((line) => ({ month, categoryId: line.id, amount: -line.available }));
  return computeBudget({ ...budget, assignments: [...budget.assignments, ...cover] }, month).readyToAssign;
}

export class UnassignedMoney {
  private readonly months: Month[];
  private left: Minor[];
  private uncovered: Minor = 0;

  constructor(
    private readonly startMonth: Month,
    assignments: BudgetInput['assignments'],
    toShareOut: Minor,
  ) {
    const ahead = assignments.filter((assignment) => assignment.month > startMonth);
    const lastMonth = ahead.reduce((last, { month }) => (month > last ? month : last), startMonth);
    this.months = monthRange(startMonth, lastMonth);
    const assignedBy = this.months.map((month) => sum(ahead.filter((each) => each.month <= month).map((each) => each.amount)));
    const most = Math.max(...assignedBy);
    this.left = assignedBy.map((soFar) => toShareOut + most - soFar);
  }

  roomIn(month: Month): Minor {
    const from = Math.min(monthRange(this.startMonth, month).length, this.months.length) - 1;
    return Math.max(Math.min(...this.left.slice(from)) - (month > this.startMonth ? this.uncovered : 0), 0);
  }

  roomInLastMonth(): Minor {
    return this.roomIn(this.lastMonth());
  }

  hasAny(): boolean {
    return this.roomIn(addMonths(this.lastMonth(), 1)) > 0;
  }

  take(month: Month, amount: Minor): void {
    const last = this.months.length - 1;
    this.left = this.left.map((left, index) => (index === last || (this.months[index] as Month) >= month ? left - amount : left));
  }

  leaveUncovered(amount: Minor): void {
    this.uncovered = amount;
  }

  leastLeft(): Minor {
    return Math.min(...this.left);
  }

  private lastMonth(): Month {
    return this.months.at(-1) as Month;
  }
}
