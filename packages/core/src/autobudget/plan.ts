import { computeBudget, linesOf, type BudgetInput } from '../budget/index.ts';
import type { Minor } from '../money.ts';
import { addDays, addMonths, monthOf, monthRange, type IsoDate, type Month } from '../month.ts';
import { isShortTarget, targetMonth, type TargetFunding, type TargetRule } from '../targets.ts';
import type { BudgetCategoryLine } from '../types.ts';
import { unpaidBillsByDay, type Bill } from './bills.ts';
import { CategoryMoney } from './category-money.ts';
import { MAX_PERIODS, lastDayOfMonthWith, periodMonth } from './horizon.ts';
import type { AutoBudgetInput, AutoBudgetPeriod, AutoBudgetStep } from './types.ts';
import { UnassignedMoney, readyToAssignOnceCovered } from './unassigned-money.ts';

interface FundedTarget {
  categoryId: string;
  rule: TargetRule;
  setIn: Month;
  funding: Required<TargetFunding>;
}

export class AutoBudgetPlan {
  readonly steps: AutoBudgetStep[] = [];
  readonly periods: AutoBudgetPeriod[] = [];
  readonly opening: Minor;
  readonly unassigned: UnassignedMoney;
  assigned: Minor = 0;
  private readonly lines: readonly BudgetCategoryLine[];
  private readonly categories: CategoryMoney;
  private readonly bills: ReadonlyMap<IsoDate, readonly Bill[]>;
  private readonly startMonth: Month;
  private readonly cover: Minor;

  constructor(
    private readonly input: AutoBudgetInput,
    budget: BudgetInput,
  ) {
    this.startMonth = monthOf(input.today);
    const now = computeBudget(budget, this.startMonth);
    this.lines = linesOf(now);
    this.categories = new CategoryMoney(budget, this.startMonth, this.lines);
    const known = new Set(this.lines.map((line) => line.id));
    this.bills = unpaidBillsByDay(input, known);

    const overspent = this.lines.filter((line) => line.available < 0);
    this.cover = overspent.reduce((total, line) => total - line.available, 0);
    this.unassigned = new UnassignedMoney(
      this.startMonth,
      budget.assignments.filter((assignment) => known.has(assignment.categoryId)),
      readyToAssignOnceCovered(budget, this.startMonth, now.readyToAssign, overspent) + this.cover,
    );
    this.opening = this.unassigned.roomInLastMonth();
  }

  coverOverspending(): void {
    for (const line of this.lines) {
      if (line.available >= 0) continue;
      this.give(this.startMonth, line.id, -line.available, { kind: 'overspend', overspent: -line.available });
      this.categories.emptyBalanceOf(line.id);
    }
    this.unassigned.leaveUncovered(this.cover - this.assigned);
  }

  fundPayPeriods(payDays: readonly IsoDate[]): void {
    const { today, maxPeriods = MAX_PERIODS } = this.input;
    let planned = this.startMonth;
    let start: IsoDate | undefined = today;
    while (start !== undefined && this.unassigned.hasAny() && this.periods.length < maxPeriods) {
      const from: IsoDate = start;
      const next = payDays.find((day) => day > from);
      const end = next ? addDays(next, -1) : lastDayOfMonthWith(from);
      const period = { start: from, end, month: periodMonth(from, end) };
      this.periods.push(period);
      this.fundBills(period);
      for (const month of monthRange(planned, period.month)) this.fundMonthsTargets(month);
      planned = addMonths(period.month, 1);
      if (this.unassigned.hasAny()) for (const month of monthRange(planned, monthOf(end))) this.fundShortTargets(month, end);
      start = next;
    }
  }

  private give(month: Month, categoryId: string, want: Minor, reason: AutoBudgetStep['reason']): void {
    const amount = Math.min(want, this.unassigned.roomIn(month));
    this.assigned += amount;
    this.unassigned.take(month, amount);
    this.steps.push({ month, categoryId, amount, reason });
    this.categories.give(month, categoryId, amount);
  }

  private fundBills({ start, end }: AutoBudgetPeriod): void {
    for (let day = start; day <= end && this.unassigned.hasAny(); day = addDays(day, 1)) {
      const month = monthOf(day);
      if (!this.categories.isWalkedTo(month)) {
        this.categories.walkTo(month);
        this.putBackTakenOut(month);
      }
      for (const bill of this.bills.get(day) ?? []) this.fundBill(month, bill);
    }
  }

  private fundBill(month: Month, { name, date, categoryId, cost }: Bill): void {
    const had = this.categories.balanceOf(categoryId);
    if (cost > had) this.give(month, categoryId, cost - had, { kind: 'payment', name, date, cost, had: Math.max(had, 0) });
    this.categories.payBill(month, categoryId, cost);
  }

  private putBackTakenOut(month: Month): void {
    for (const { id } of this.lines) {
      const had = this.categories.assignedBeforePlan(month, id);
      if (had >= 0) continue;
      const rule = this.categories.targetFor(id, month)?.rule;
      if (rule) {
        const snoozed = this.categories.isSnoozedIn(id, month);
        this.give(month, id, -had, { kind: 'target', rule, goal: 0, had, ...(snoozed && { snoozed }) });
        continue;
      }
      const overspent = -this.categories.balanceOf(id);
      if (overspent > 0) this.give(month, id, overspent, { kind: 'overspend', overspent, ahead: true });
    }
  }

  private targetsIn(month: Month): FundedTarget[] {
    return this.lines.flatMap(({ id }) => {
      const found = this.categories.targetFor(id, month);
      return found ? [{ categoryId: id, ...found, funding: this.categories.fundingOf(month, id) }] : [];
    });
  }

  private fundMonthsTargets(month: Month): void {
    const targets = this.targetsIn(month);
    this.fundEachTimeDue(month, targets);
    for (const target of targets) this.fundMonthsShare(month, target);
  }

  private fundShortTargets(month: Month, until: IsoDate): void {
    this.fundEachTimeDue(month, this.targetsIn(month), until);
  }

  private fundEachTimeDue(month: Month, targets: readonly FundedTarget[], until?: IsoDate): void {
    const times = targets
      .filter(({ rule }) => isShortTarget(rule))
      .flatMap((target) =>
        targetMonth(target.rule, target.setIn, month, target.funding).dates.map((date, index) => ({ target, date, count: index + 1 })),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    for (const { target, date, count } of times) {
      if (until !== undefined && date > until) return;
      const { categoryId, rule, setIn, funding } = target;
      const { funded } = targetMonth(rule, setIn, month, funding);
      const goal = rule.amount * count;
      if (goal > funded) this.give(month, categoryId, goal - funded, { kind: 'target', date, rule, goal, had: funded });
    }
  }

  private fundMonthsShare(month: Month, { categoryId, rule, setIn, funding }: FundedTarget): void {
    const snoozed = funding.snoozedIn(month);
    if (isShortTarget(rule) && !snoozed) return;
    const { need, funded, progress } = targetMonth(rule, setIn, month, funding);
    const want = Math.min(need - funded, progress ? Math.max(progress.total - progress.saved, 0) : Infinity);
    if (want > 0) this.give(month, categoryId, want, { kind: 'target', rule, goal: need, had: funded, ...(snoozed && { snoozed }) });
  }
}
