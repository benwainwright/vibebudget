import { computeBudget, isSnoozed, linesOf, targetIn, type BudgetInput } from '../budget/index.ts';
import type { Minor } from '../money.ts';
import { addMonths, type Month } from '../month.ts';
import { isShortTarget, leftoverCounts, ruleOf, targetMonth, type TargetFunding, type TargetRule } from '../targets.ts';
import { addToTotal } from '../collections.ts';
import type { BudgetCategoryLine } from '../types.ts';

const keyOf = (month: Month, categoryId: string) => `${month}|${categoryId}`;

/** What each category has as the plan walks forward, month by month. */
export class CategoryMoney {
  /** The month the plan has walked to. */
  private walked: Month;
  private readonly lines: ReadonlyMap<string, BudgetCategoryLine>;
  /** What each category has to spend now. */
  private readonly balance = new Map<string, Minor>();
  /** What each category was assigned in each month walked to. */
  private readonly given = new Map<string, Minor>();
  /** What each category had going into each month. */
  private readonly opened = new Map<string, Minor>();
  /** What each category had at the end of each month walked through. */
  private readonly closed = new Map<string, Minor>();
  /** What each category's scheduled payments came to in each month. */
  private readonly due = new Map<string, Minor>();
  /** What the budget had assigned in each month before the plan. */
  private readonly existing = new Map<string, Minor>();

  constructor(
    private readonly budget: BudgetInput,
    private readonly startMonth: Month,
    private readonly ordered: readonly BudgetCategoryLine[],
  ) {
    this.walked = startMonth;
    this.lines = new Map(ordered.map((line) => [line.id, line]));
    // Money left over from last month counts towards targets.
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

  /**
   * Gives a category money in a month. A pay period can run into the next
   * month before the targets of the one it started in are funded. Only what
   * of that carries over is there for the later months.
   */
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

  /** Walks on to a month: what's left carries in, as far as it counts, plus anything already assigned to it. */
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

  /** How much of what a category ends a month with counts for the next. */
  private carriedOver(line: BudgetCategoryLine, from: Month, left: Minor): Minor {
    // A new month needs money of its own: what's left over is taken to be spent by then.
    const next = this.targetFor(line.id, addMonths(from, 1))?.rule ?? null;
    // With no target, it only needs what its payments do, and this month's, late ones too, have been taken off.
    if (!next) return Math.max(left, 0);
    if (!leftoverCounts(next, addMonths(from, 1), this.startMonth, line.activity < 0)) return 0;
    // A longer target's money is taken to be spent when it falls due, as far as payments
    // and this month's spending so far don't already account for it.
    const found = isShortTarget(next) ? null : this.targetFor(line.id, from);
    // Refilled already, with nothing spent from it, or only now starting to be saved for.
    if (!found) return Math.max(left, 0);
    const { dates } = targetMonth(found.rule, found.setIn, from, this.fundingOf(from, line.id));
    return Math.max(left - Math.max(found.rule.amount * dates.length - this.spentIn(line, from), 0), 0);
  }

  private spentIn(line: BudgetCategoryLine, month: Month): Minor {
    const spentSoFar = month === this.startMonth ? Math.max(-line.activity, 0) : 0;
    return (this.due.get(keyOf(month, line.id)) ?? 0) + spentSoFar;
  }
}
