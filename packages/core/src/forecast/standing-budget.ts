import { computeBudget, linesOf } from '#src/budget/compute-budget.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import type { Minor } from '#src/money.ts';
import { monthOf, type IsoDate, type Month } from '#src/month.ts';
import type { BudgetCategoryLine } from '#src/types.ts';

export class StandingBudget {
  public readonly budget: BudgetInput;
  private readonly transactions: BudgetInput['transactions'][number][];
  private readonly assignments: BudgetInput['assignments'][number][];
  private standing: { month: Month; lines: Map<string, BudgetCategoryLine> } | null = null;

  public constructor(budget: BudgetInput) {
    this.transactions = [...budget.transactions];
    this.assignments = [...budget.assignments];
    this.budget = { ...budget, transactions: this.transactions, assignments: this.assignments };
  }

  public linesIn(month: Month): ReadonlyMap<string, BudgetCategoryLine> {
    if (this.standing?.month !== month) {
      this.standing = { month, lines: new Map(linesOf(computeBudget({ input: this.budget, month })).map((line) => [line.id, line])) };
    }
    return this.standing.lines;
  }

  public availableOn(date: IsoDate, categoryId: string): Minor {
    return Math.max(this.linesIn(monthOf(date)).get(categoryId)?.available ?? 0, 0);
  }

  public assign(assignments: BudgetInput['assignments']): void {
    this.assignments.push(...assignments);
    this.standing = null;
  }

  public spend({ date, categoryId, amount }: { date: IsoDate; categoryId: string | null; amount: Minor }): void {
    this.transactions.push({ date, amount, categoryId });
    const line = categoryId === null ? undefined : this.linesIn(monthOf(date)).get(categoryId);
    if (line) {
      line.available += amount;
    }
  }
}
