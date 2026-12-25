import { computeBudget, type BudgetInput } from '../budget/index.ts';
import { sum, type Minor } from '../money.ts';
import { addMonths, monthRange, type Month } from '../month.ts';
import type { BudgetCategoryLine } from '../types.ts';

/** What Ready to Assign would be with every overspent category in the month covered. */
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

/**
 * What each month has left to assign, from the first to the last with
 * anything assigned. Assigning in a month takes from it and every later one,
 * and Ready to Assign is the least any of them has.
 */
export class UnassignedMoney {
  private readonly months: Month[];
  private left: Minor[];
  /** Overspending there wasn't the money to cover comes out of the months after the first one. */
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

  /** What can still be assigned in a month. */
  roomIn(month: Month): Minor {
    const from = Math.min(monthRange(this.startMonth, month).length, this.months.length) - 1;
    return Math.max(Math.min(...this.left.slice(from)) - (month > this.startMonth ? this.uncovered : 0), 0);
  }

  roomInLastMonth(): Minor {
    return this.roomIn(this.lastMonth());
  }

  /** Whether any is left. The last month has everything that is, as money is there from some month on. */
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
