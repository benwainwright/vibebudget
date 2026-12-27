import { required } from '#src/lookup.ts';
import { monthBalances } from '#src/budget/balances.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { inTextOrder } from '#src/collections.ts';
import { sum, type Minor } from '#src/money.ts';
import { addMonths, monthRange, type Month } from '#src/month.ts';
import type { BudgetCategoryLine } from '#src/types.ts';

interface ReadyToAssignOnceCoveredInput {
  budget: BudgetInput;
  month: Month;
  readyToAssign: Minor;
  overspent: readonly BudgetCategoryLine[];
}

export function readyToAssignOnceCovered({
  budget,
  month,
  readyToAssign,
  overspent,
}: ReadyToAssignOnceCoveredInput): Minor {
  if (overspent.length === 0) {
    return readyToAssign;
  }
  const cover = overspent.map((line) => ({ month, categoryId: line.id, amount: -line.available }));
  return monthBalances({ ...budget, assignments: [...budget.assignments, ...cover] }, month)
    .readyToAssign;
}

interface UnassignedMoneyParts {
  startMonth: Month;
  assignments: BudgetInput['assignments'];
  toShareOut: Minor;
}

export class UnassignedMoney {
  private readonly months: Month[];
  private left: Minor[];
  private uncovered: Minor = 0;
  private readonly startMonth: Month;

  public constructor({ startMonth, assignments, toShareOut }: UnassignedMoneyParts) {
    this.startMonth = startMonth;
    const ahead = assignments.filter((assignment) => assignment.month > startMonth);
    const lastMonth = required(
      [startMonth, ...ahead.map(({ month }) => month)].toSorted(inTextOrder).at(-1),
    );
    this.months = monthRange(startMonth, lastMonth);
    const assignedBy = this.months.map((month) =>
      sum(ahead.filter((each) => each.month <= month).map((each) => each.amount)),
    );
    const most = Math.max(...assignedBy);
    this.left = assignedBy.map((soFar) => toShareOut + most - soFar);
  }

  public roomIn(month: Month): Minor {
    const from = Math.min(monthRange(this.startMonth, month).length, this.months.length) - 1;
    return Math.max(
      Math.min(...this.left.slice(from)) - (month > this.startMonth ? this.uncovered : 0),
      0,
    );
  }

  public roomInLastMonth(): Minor {
    return this.roomIn(this.lastMonth());
  }

  public hasAny(): boolean {
    return this.roomIn(addMonths(this.lastMonth(), 1)) > 0;
  }

  public take(month: Month, amount: Minor): void {
    const last = this.months.length - 1;
    this.left = this.left.map((left, index) =>
      index === last || required(this.months.at(index)) >= month ? left - amount : left,
    );
  }

  public leaveUncovered(amount: Minor): void {
    this.uncovered = amount;
  }

  public leastLeft(): Minor {
    return Math.min(...this.left);
  }

  private lastMonth(): Month {
    return required(this.months.at(-1));
  }
}
