import { computeBudget, isSnoozed, linesOf, targetIn, type BudgetInput } from '../budget/index.ts';
import type { Minor } from '../money.ts';
import { addMonths, type Month } from '../month.ts';
import { isShortTarget, leftoverCounts, ruleOf, targetMonth, type TargetFunding, type TargetRule } from '../targets.ts';
import { addToTotal } from '../collections.ts';
import type { BudgetCategoryLine } from '../types.ts';

const keyOf = (month: Month, categoryId: string) => `${month}|${categoryId}`;

export class CategoryMoney {
  private walked: Month;
  private readonly lines: ReadonlyMap<string, BudgetCategoryLine>;
  private readonly balance = new Map<string, Minor>();
  private readonly given = new Map<string, Minor>();
  private readonly opened = new Map<string, Minor>();
  private readonly closed = new Map<string, Minor>();
  private readonly due = new Map<string, Minor>();
  private readonly existing = new Map<string, Minor>();

  constructor(
    private readonly budget: BudgetInput,
    private readonly startMonth: Month,
    private readonly ordered: readonly BudgetCategoryLine[],
  ) {
    this.walked = startMonth;
    this.lines = new Map(ordered.map((line) => [line.id, line]));
    const before = new Map(linesOf(computeBudget(budget, addMonths(startMonth, -1))).map((line) => [line.id, line.available]));
    for (const line of ordered) {
      this.balance.set(line.id, Math.max(line.available, 0));
      this.given.set(keyOf(startMonth, line.id), line.assigned);
      this.opened.set(keyOf(startMonth, line.id), Math.max(before.get(line.id) as Minor, 0));
    }
    for (const { month, categoryId, amount } of budget.assignments) addToTotal(this.existing, keyOf(month, categoryId), amount);
  }

  targetFor(categoryId: string, month: Month): { rule: TargetRule; setIn: Month } | null {
    const set = targetIn(this.budget.targets, categoryId, month);
    return set?.amount != null ? { rule: ruleOf({ ...set, amount: set.amount }), setIn: set.month } : null;
  }

  isSnoozedIn(categoryId: string, month: Month): boolean {
    return isSnoozed(this.budget.snoozes, categoryId, month);
  }

  fundingOf(month: Month, categoryId: string): Required<TargetFunding> {
    return {
      assignedIn: (earlier) => this.assignedIn(earlier, categoryId),
      leftover: this.opened.get(keyOf(month, categoryId)) as Minor,
      snoozedIn: (other) => this.isSnoozedIn(categoryId, other),
    };
  }

  balanceOf(categoryId: string): Minor {
    return this.balance.get(categoryId) as Minor;
  }

  assignedBeforePlan(month: Month, categoryId: string): Minor {
    return this.existing.get(keyOf(month, categoryId)) ?? 0;
  }

  isWalkedTo(month: Month): boolean {
    return month === this.walked;
  }

  emptyBalanceOf(categoryId: string): void {
    this.balance.set(categoryId, 0);
  }

  payBill(month: Month, categoryId: string, cost: Minor): void {
    addToTotal(this.balance, categoryId, -cost);
    addToTotal(this.due, keyOf(month, categoryId), cost);
  }

  give(month: Month, categoryId: string, amount: Minor): void {
    addToTotal(this.given, keyOf(month, categoryId), amount);
    let extra = amount;
    for (let from = month; from < this.walked; from = addMonths(from, 1)) {
      const line = this.lines.get(categoryId) as BudgetCategoryLine;
      const left = this.closed.get(keyOf(from, categoryId)) as Minor;
      this.closed.set(keyOf(from, categoryId), left + extra);
      extra = this.carriedOver(line, from, left + extra) - this.carriedOver(line, from, left);
      addToTotal(this.opened, keyOf(addMonths(from, 1), categoryId), extra);
    }
    addToTotal(this.balance, categoryId, extra);
  }

  walkTo(month: Month): void {
    for (const line of this.ordered) {
      const left = this.balanceOf(line.id);
      const carries = this.carriedOver(line, this.walked, left);
      const already = this.assignedBeforePlan(month, line.id);
      this.closed.set(keyOf(this.walked, line.id), left);
      this.opened.set(keyOf(month, line.id), carries);
      this.given.set(keyOf(month, line.id), already);
      this.balance.set(line.id, carries + already);
    }
    this.walked = month;
  }

  private assignedIn(month: Month, categoryId: string): Minor {
    if (month < this.startMonth) return this.assignedBeforePlan(month, categoryId);
    return this.given.get(keyOf(month, categoryId)) as Minor;
  }

  private carriedOver(line: BudgetCategoryLine, from: Month, left: Minor): Minor {
    const next = this.targetFor(line.id, addMonths(from, 1))?.rule ?? null;
    if (!next) return Math.max(left, 0);
    if (!leftoverCounts(next, addMonths(from, 1), this.startMonth, line.activity < 0)) return 0;
    const found = isShortTarget(next) ? null : this.targetFor(line.id, from);
    if (!found) return Math.max(left, 0);
    const { dates } = targetMonth(found.rule, found.setIn, from, this.fundingOf(from, line.id));
    return Math.max(left - Math.max(found.rule.amount * dates.length - this.spentIn(line, from), 0), 0);
  }

  private spentIn(line: BudgetCategoryLine, month: Month): Minor {
    const spentSoFar = month === this.startMonth ? Math.max(-line.activity, 0) : 0;
    return (this.due.get(keyOf(month, line.id)) ?? 0) + spentSoFar;
  }
}
