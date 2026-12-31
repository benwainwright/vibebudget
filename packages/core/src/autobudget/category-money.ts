import { requirePresent } from '#src/lookup.ts';
import { computeMonthBalances } from '#src/budget/balances.ts';
import { readAskedLessIn, toRule, findTargetIn } from '#src/budget/target-in.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import type { Minor } from '#src/money.ts';
import { addMonths, type Month } from '#src/month.ts';
import { isShortTarget, isLeftoverCounted, buildTargetMonth, type TargetFunding, type TargetRule } from '#src/targets.ts';
import { addToTotal } from '#src/collections.ts';
import type { BudgetCategoryLine } from '#src/types.ts';

const buildKey = (month: Month, categoryId: string) => `${month}|${categoryId}`;

interface CategoryMoneyParts {
  budget: BudgetInput;
  startMonth: Month;
  ordered: readonly BudgetCategoryLine[];
}

export class CategoryMoney {
  private walked: Month;
  private readonly lines: ReadonlyMap<string, BudgetCategoryLine>;
  private readonly balance = new Map<string, Minor>();
  private readonly given = new Map<string, Minor>();
  private readonly opened = new Map<string, Minor>();
  private readonly closed = new Map<string, Minor>();
  private readonly due = new Map<string, Minor>();
  private readonly existing = new Map<string, Minor>();
  private readonly budget: BudgetInput;
  private readonly startMonth: Month;
  private readonly ordered: readonly BudgetCategoryLine[];

  public constructor({ budget, startMonth, ordered }: CategoryMoneyParts) {
    this.budget = budget;
    this.startMonth = startMonth;
    this.ordered = ordered;
    this.walked = startMonth;
    this.lines = new Map(ordered.map((line) => [line.id, line]));

    const lastMonth = addMonths(startMonth, -1);
    const { available: before } = computeMonthBalances(budget, lastMonth);
    for (const line of ordered) {
      this.balance.set(line.id, Math.max(line.available, 0));
      this.given.set(buildKey(startMonth, line.id), line.assigned);
      const left = requirePresent(before.get(line.id));
      this.opened.set(buildKey(startMonth, line.id), Math.max(left, 0));
    }
    for (const { month, categoryId, amount } of budget.assignments) {
      addToTotal({ totals: this.existing, key: buildKey(month, categoryId), amount });
    }
  }

  public findTargetFor(categoryId: string, month: Month): { rule: TargetRule; setIn: Month } | null {
    const set = findTargetIn({ targets: this.budget.targets, categoryId, month });
    const rule = toRule(set);
    return set === null || rule === null ? null : { rule, setIn: set.month };
  }

  public buildFundingOf(month: Month, categoryId: string): Required<TargetFunding> {
    return {
      computeAssignedIn: (earlier) => this.computeAssignedIn(earlier, categoryId),
      leftover: requirePresent(this.opened.get(buildKey(month, categoryId))),
      ...readAskedLessIn(this.budget, categoryId),
    };
  }

  public computeBalanceOf(categoryId: string): Minor {
    return requirePresent(this.balance.get(categoryId));
  }

  public computeAssignedBeforePlan(month: Month, categoryId: string): Minor {
    return this.existing.get(buildKey(month, categoryId)) ?? 0;
  }

  public isWalkedTo(month: Month): boolean {
    return month === this.walked;
  }

  public hasReached(month: Month): boolean {
    return month <= this.walked;
  }

  public clearBalance(categoryId: string): void {
    this.balance.set(categoryId, 0);
  }

  public payBill({ month, categoryId, cost }: { month: Month; categoryId: string; cost: Minor }): void {
    addToTotal({ totals: this.balance, key: categoryId, amount: -cost });
    addToTotal({ totals: this.due, key: buildKey(month, categoryId), amount: cost });
  }

  public give({ month, categoryId, amount }: { month: Month; categoryId: string; amount: Minor }): void {
    addToTotal({ totals: this.given, key: buildKey(month, categoryId), amount });
    let extra = amount;
    for (let from = month; from < this.walked; from = addMonths(from, 1)) {
      const line = requirePresent(this.lines.get(categoryId));
      const left = requirePresent(this.closed.get(buildKey(from, categoryId)));
      this.closed.set(buildKey(from, categoryId), left + extra);
      extra = this.computeCarriedOver({ line, from, left: left + extra }) - this.computeCarriedOver({ line, from, left });
      addToTotal({ totals: this.opened, key: buildKey(addMonths(from, 1), categoryId), amount: extra });
    }
    addToTotal({ totals: this.balance, key: categoryId, amount: extra });
  }

  public walkTo(month: Month): void {
    for (const line of this.ordered) {
      const left = this.computeBalanceOf(line.id);
      const carries = this.computeCarriedOver({ line, from: this.walked, left });
      const already = this.computeAssignedBeforePlan(month, line.id);
      this.closed.set(buildKey(this.walked, line.id), left);
      this.opened.set(buildKey(month, line.id), carries);
      this.given.set(buildKey(month, line.id), already);
      this.balance.set(line.id, carries + already);
    }
    this.walked = month;
  }

  private computeAssignedIn(month: Month, categoryId: string): Minor {
    return month < this.startMonth
      ? this.computeAssignedBeforePlan(month, categoryId)
      : requirePresent(this.given.get(buildKey(month, categoryId)));
  }

  private computeCarriedOver({ line, from, left }: { line: BudgetCategoryLine; from: Month; left: Minor }): Minor {
    const next = this.findTargetFor(line.id, addMonths(from, 1))?.rule ?? null;

    if (!next) {
      return Math.max(left, 0);
    }
    if (!isLeftoverCounted({ rule: next, month: addMonths(from, 1), current: this.startMonth, spent: line.activity < 0 })) {
      return 0;
    }

    const found = isShortTarget(next) ? null : this.findTargetFor(line.id, from);

    if (!found) {
      return Math.max(left, 0);
    }
    const { dates } = buildTargetMonth({ rule: found.rule, setIn: found.setIn, month: from, funding: this.buildFundingOf(from, line.id) });
    return Math.max(left - Math.max(found.rule.amount * dates.length - this.computeSpentIn(line, from), 0), 0);
  }

  private computeSpentIn(line: BudgetCategoryLine, month: Month): Minor {
    const spentSoFar = month === this.startMonth ? Math.max(-line.activity, 0) : 0;
    return (this.due.get(buildKey(month, line.id)) ?? 0) + spentSoFar;
  }
}
