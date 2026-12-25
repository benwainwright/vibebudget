import { computeBudget, linesOf, type BudgetInput } from '../budget/index.ts';
import type { Minor } from '../money.ts';
import { monthOf, type IsoDate, type Month } from '../month.ts';
import type { BudgetCategoryLine } from '../types.ts';

export class StandingBudget {
  private readonly transactions: BudgetInput['transactions'][number][];
  private readonly assignments: BudgetInput['assignments'][number][];
  private standing: { month: Month; lines: Map<string, BudgetCategoryLine> } | null = null;

  readonly budget: BudgetInput;

  constructor(budget: BudgetInput) {
    this.transactions = [...budget.transactions];
    this.assignments = [...budget.assignments];
    this.budget = { ...budget, transactions: this.transactions, assignments: this.assignments };
  }

  linesIn(month: Month): ReadonlyMap<string, BudgetCategoryLine> {
    if (this.standing?.month !== month) {
      this.standing = { month, lines: new Map(linesOf(computeBudget({ input: this.budget, month })).map((line) => [line.id, line])) };
    }
    return this.standing.lines;
  }

  availableOn(date: IsoDate, categoryId: string): Minor {
    return Math.max(this.linesIn(monthOf(date)).get(categoryId)?.available ?? 0, 0);
  }

  assign(assignments: BudgetInput['assignments']): void {
    this.assignments.push(...assignments);
    this.standing = null;
  }

  spend({ date, categoryId, amount }: { date: IsoDate; categoryId: string | null; amount: Minor }): void {
    this.transactions.push({ date, amount, categoryId });
    const line = categoryId === null ? undefined : this.linesIn(monthOf(date)).get(categoryId);
    if (line) line.available += amount;
  }
}
