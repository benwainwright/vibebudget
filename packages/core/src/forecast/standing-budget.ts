import { computeBudget, linesOf } from '#src/budget/compute-budget.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import type { Minor } from '#src/money.ts';
import { monthOf, type IsoDate, type Month } from '#src/month.ts';
import type { BudgetCategoryLine } from '#src/types.ts';
import { MonthlySums } from './monthly-sums.ts';

export class StandingBudget {
  public readonly budget: BudgetInput;
  private readonly transactions = new MonthlySums<string | null>();
  private readonly assignments = new MonthlySums<string>();
  private standing: { month: Month; lines: Map<string, BudgetCategoryLine> } | null = null;

  public constructor(budget: BudgetInput) {
    for (const { date, categoryId, amount } of budget.transactions) {
      this.transactions.add({ month: monthOf(date), categoryId, amount });
    }
    for (const assignment of budget.assignments) {
      this.assignments.add(assignment);
    }
    this.budget = {
      ...budget,
      transactions: this.transactions.sums,
      assignments: this.assignments.sums,
    };
  }

  public linesIn(month: Month): ReadonlyMap<string, BudgetCategoryLine> {
    if (this.standing?.month !== month) {
      this.standing = {
        month,
        lines: new Map(
          linesOf(computeBudget({ input: this.budget, month })).map((line) => [line.id, line]),
        ),
      };
    }
    return this.standing.lines;
  }

  public availableOn(date: IsoDate, categoryId: string): Minor {
    return Math.max(this.linesIn(monthOf(date)).get(categoryId)?.available ?? 0, 0);
  }

  public assign(assignments: BudgetInput['assignments']): void {
    for (const assignment of assignments) {
      this.assignments.add(assignment);
    }
    this.standing = null;
  }

  public spend({
    date,
    categoryId,
    amount,
  }: {
    date: IsoDate;
    categoryId: string | null;
    amount: Minor;
  }): void {
    this.transactions.add({ month: monthOf(date), categoryId, amount });
    const line = categoryId === null ? undefined : this.linesIn(monthOf(date)).get(categoryId);
    if (line) {
      line.available += amount;
    }
  }
}
