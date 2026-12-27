import { required } from '#src/lookup.ts';
import { monthBalances } from '#src/budget/balances.ts';
import { askedLessIn, ruleFrom, targetIn } from '#src/budget/target-in.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import type { Minor } from '#src/money.ts';
import { addMonths, type Month } from '#src/month.ts';
import {
  isShortTarget,
  isLeftoverCounted,
  targetMonth,
  type TargetFunding,
  type TargetRule,
} from '#src/targets.ts';
import { addToTotal } from '#src/collections.ts';
import type { BudgetCategoryLine } from '#src/types.ts';

const keyOf = (month: Month, categoryId: string) => `${month}|${categoryId}`;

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
    const { available: before } = monthBalances(budget, lastMonth);
    for (const line of ordered) {
      this.balance.set(line.id, Math.max(line.available, 0));
      this.given.set(keyOf(startMonth, line.id), line.assigned);
      const left = required(before.get(line.id));
      this.opened.set(keyOf(startMonth, line.id), Math.max(left, 0));
    }
    for (const { month, categoryId, amount } of budget.assignments) {
      addToTotal({ totals: this.existing, key: keyOf(month, categoryId), amount });
    }
  }

  public targetFor(categoryId: string, month: Month): { rule: TargetRule; setIn: Month } | null {
    const set = targetIn({ targets: this.budget.targets, categoryId, month });
    const rule = ruleFrom(set);
    return set === null || rule === null ? null : { rule, setIn: set.month };
  }

  public fundingOf(month: Month, categoryId: string): Required<TargetFunding> {
    return {
      assignedIn: (earlier) => this.assignedIn(earlier, categoryId),
      leftover: required(this.opened.get(keyOf(month, categoryId))),
      ...askedLessIn(this.budget, categoryId),
    };
  }

  public balanceOf(categoryId: string): Minor {
    return required(this.balance.get(categoryId));
  }

  public assignedBeforePlan(month: Month, categoryId: string): Minor {
    return this.existing.get(keyOf(month, categoryId)) ?? 0;
  }

  public isWalkedTo(month: Month): boolean {
    return month === this.walked;
  }

  public hasReached(month: Month): boolean {
    return month <= this.walked;
  }

  public emptyBalanceOf(categoryId: string): void {
    this.balance.set(categoryId, 0);
  }

  public payBill({
    month,
    categoryId,
    cost,
  }: {
    month: Month;
    categoryId: string;
    cost: Minor;
  }): void {
    addToTotal({ totals: this.balance, key: categoryId, amount: -cost });
    addToTotal({ totals: this.due, key: keyOf(month, categoryId), amount: cost });
  }

  public give({
    month,
    categoryId,
    amount,
  }: {
    month: Month;
    categoryId: string;
    amount: Minor;
  }): void {
    addToTotal({ totals: this.given, key: keyOf(month, categoryId), amount });
    let extra = amount;
    for (let from = month; from < this.walked; from = addMonths(from, 1)) {
      const line = required(this.lines.get(categoryId));
      const left = required(this.closed.get(keyOf(from, categoryId)));
      this.closed.set(keyOf(from, categoryId), left + extra);
      extra =
        this.carriedOver({ line, from, left: left + extra }) -
        this.carriedOver({ line, from, left });
      addToTotal({
        totals: this.opened,
        key: keyOf(addMonths(from, 1), categoryId),
        amount: extra,
      });
    }
    addToTotal({ totals: this.balance, key: categoryId, amount: extra });
  }

  public walkTo(month: Month): void {
    for (const line of this.ordered) {
      const left = this.balanceOf(line.id);
      const carries = this.carriedOver({ line, from: this.walked, left });
      const already = this.assignedBeforePlan(month, line.id);
      this.closed.set(keyOf(this.walked, line.id), left);
      this.opened.set(keyOf(month, line.id), carries);
      this.given.set(keyOf(month, line.id), already);
      this.balance.set(line.id, carries + already);
    }
    this.walked = month;
  }

  private assignedIn(month: Month, categoryId: string): Minor {
    return month < this.startMonth
      ? this.assignedBeforePlan(month, categoryId)
      : required(this.given.get(keyOf(month, categoryId)));
  }

  private carriedOver({
    line,
    from,
    left,
  }: {
    line: BudgetCategoryLine;
    from: Month;
    left: Minor;
  }): Minor {
    const next = this.targetFor(line.id, addMonths(from, 1))?.rule ?? null;

    if (!next) {
      return Math.max(left, 0);
    }
    if (
      !isLeftoverCounted({
        rule: next,
        month: addMonths(from, 1),
        current: this.startMonth,
        spent: line.activity < 0,
      })
    ) {
      return 0;
    }

    const found = isShortTarget(next) ? null : this.targetFor(line.id, from);

    if (!found) {
      return Math.max(left, 0);
    }
    const { dates } = targetMonth({
      rule: found.rule,
      setIn: found.setIn,
      month: from,
      funding: this.fundingOf(from, line.id),
    });
    return Math.max(
      left - Math.max(found.rule.amount * dates.length - this.spentIn(line, from), 0),
      0,
    );
  }

  private spentIn(line: BudgetCategoryLine, month: Month): Minor {
    const spentSoFar = month === this.startMonth ? Math.max(-line.activity, 0) : 0;
    return (this.due.get(keyOf(month, line.id)) ?? 0) + spentSoFar;
  }
}
