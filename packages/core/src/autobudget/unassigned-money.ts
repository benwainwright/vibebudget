import { requirePresent } from '#src/lookup.ts';
import { computeMonthBalances } from '#src/budget/balances.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { compareText } from '#src/collections.ts';
import { sum, type Minor } from '#src/money.ts';
import { addMonths, listMonths, type Month } from '#src/month.ts';
import type { BudgetCategoryLine } from '#src/types.ts';

interface ReadyToAssignOnceCoveredInput {
  budget: BudgetInput;
  month: Month;
  readyToAssign: Minor;
  overspent: readonly BudgetCategoryLine[];
}

export function computeReadyToAssignOnceCovered({ budget, month, readyToAssign, overspent }: ReadyToAssignOnceCoveredInput): Minor {
  if (overspent.length === 0) {
    return readyToAssign;
  }
  const cover = overspent.map((line) => ({ month, categoryId: line.id, amount: -line.available }));
  return computeMonthBalances({ ...budget, assignments: [...budget.assignments, ...cover] }, month).readyToAssign;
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
    const lastMonth = requirePresent([startMonth, ...ahead.map(({ month }) => month)].toSorted(compareText).at(-1));
    this.months = listMonths(startMonth, lastMonth);
    const assignedBy = this.months.map((month) => sum(ahead.filter((each) => each.month <= month).map((each) => each.amount)));
    const most = Math.max(...assignedBy);
    this.left = assignedBy.map((soFar) => toShareOut + most - soFar);
  }

  public computeRoomIn(month: Month): Minor {
    const from = Math.min(listMonths(this.startMonth, month).length, this.months.length) - 1;
    return Math.max(Math.min(...this.left.slice(from)) - (month > this.startMonth ? this.uncovered : 0), 0);
  }

  public computeRoomInLastMonth(): Minor {
    return this.computeRoomIn(this.getLastMonth());
  }

  public hasAny(): boolean {
    return this.computeRoomIn(addMonths(this.getLastMonth(), 1)) > 0;
  }

  public take(month: Month, amount: Minor): void {
    const last = this.months.length - 1;
    this.left = this.left.map((left, index) => (index === last || requirePresent(this.months.at(index)) >= month ? left - amount : left));
  }

  public leaveUncovered(amount: Minor): void {
    this.uncovered = amount;
  }

  public computeLeastLeft(): Minor {
    return Math.min(...this.left);
  }

  private getLastMonth(): Month {
    return requirePresent(this.months.at(-1));
  }
}
