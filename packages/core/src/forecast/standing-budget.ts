import { computeBudget, linesOf, type BudgetInput } from '../budget/index.ts';
import type { Minor } from '../money.ts';
import { monthOf, type IsoDate, type Month } from '../month.ts';
import type { BudgetCategoryLine } from '../types.ts';

/** The budget as it plays out: what's assigned, and what's been spent. */
export class StandingBudget {
  private readonly transactions: BudgetInput['transactions'][number][];
  private readonly assignments: BudgetInput['assignments'][number][];
  readonly budget: BudgetInput;
  /** Worked out again only when the month or what's assigned changes, as spending only takes from what's there. */
  private standing: { month: Month; lines: Map<string, BudgetCategoryLine> } | null = null;

  constructor(budget: BudgetInput) {
    this.transactions = [...budget.transactions];
    this.assignments = [...budget.assignments];
    this.budget = { ...budget, transactions: this.transactions, assignments: this.assignments };
  }

  /** Each category as it stands in a month, by its id. */
  linesIn(month: Month): ReadonlyMap<string, BudgetCategoryLine> {
    if (this.standing?.month !== month) {
      this.standing = { month, lines: new Map(linesOf(computeBudget(this.budget, month)).map((line) => [line.id, line])) };
    }
    return this.standing.lines;
  }

  /** What a category has to spend on a day, or nothing when it's overspent. */
  availableOn(date: IsoDate, categoryId: string): Minor {
    return Math.max(this.linesIn(monthOf(date)).get(categoryId)?.available ?? 0, 0);
  }

  assign(assignments: BudgetInput['assignments']): void {
    this.assignments.push(...assignments);
    this.standing = null;
  }

  spend(date: IsoDate, categoryId: string | null, amount: Minor): void {
    this.transactions.push({ date, amount, categoryId });
    const line = categoryId === null ? undefined : this.linesIn(monthOf(date)).get(categoryId);
    if (line) line.available += amount;
  }
}
