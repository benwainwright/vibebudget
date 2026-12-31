import { hasText } from '#src/text.ts';
import { computeBudget, listLinesOf } from '#src/budget/compute-budget.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import type { Minor } from '#src/money.ts';
import { addDays, addMonths, getMonthOf, listMonths, type IsoDate, type Month } from '#src/month.ts';
import { isShortTarget, buildTargetMonth, type TargetFunding, type TargetRule } from '#src/targets.ts';
import type { BudgetCategoryLine } from '#src/types.ts';
import { groupUnpaidBillsByDay, type Bill } from './bills.ts';
import { CategoryMoney } from './category-money.ts';
import { MAX_PERIODS, findLastDayOfMonth, findPeriodMonth } from './horizon.ts';
import type { AutoBudgetInput, AutoBudgetPeriod, AutoBudgetStep } from './types.ts';
import { UnassignedMoney, computeReadyToAssignOnceCovered } from './unassigned-money.ts';

interface FundedTarget {
  categoryId: string;
  rule: TargetRule;
  setIn: Month;
  funding: Required<TargetFunding>;
}

interface GiveInput {
  month: Month;
  categoryId: string;
  want: Minor;
  reason: AutoBudgetStep['reason'];
}

function buildGivenUpReason({ computeGivenUpIn }: FundedTarget['funding'], month: Month): { givenUp?: Minor } {
  const givenUp = computeGivenUpIn(month);
  return givenUp > 0 ? { givenUp } : {};
}

export class AutoBudgetPlan {
  public readonly steps: AutoBudgetStep[] = [];
  public readonly periods: AutoBudgetPeriod[] = [];
  public readonly opening: Minor;
  public readonly unassigned: UnassignedMoney;
  public assigned: Minor = 0;
  private readonly lines: readonly BudgetCategoryLine[];
  private readonly categories: CategoryMoney;
  private readonly bills: ReadonlyMap<IsoDate, readonly Bill[]>;
  private readonly startMonth: Month;
  private readonly cover: Minor;

  public constructor(
    private readonly input: AutoBudgetInput,
    budget: BudgetInput,
  ) {
    this.startMonth = getMonthOf(input.today);
    const now = computeBudget({ input: budget, month: this.startMonth });
    this.lines = listLinesOf(now);
    this.categories = new CategoryMoney({ budget, startMonth: this.startMonth, ordered: this.lines });
    const known = new Set(this.lines.map((line) => line.id));
    this.bills = groupUnpaidBillsByDay(input, known);

    const overspent = this.lines.filter((line) => line.available < 0);
    this.cover = overspent.reduce((total, line) => total - line.available, 0);
    this.unassigned = new UnassignedMoney({
      startMonth: this.startMonth,
      assignments: budget.assignments.filter((assignment) => known.has(assignment.categoryId)),
      toShareOut:
        computeReadyToAssignOnceCovered({ budget, month: this.startMonth, readyToAssign: now.readyToAssign, overspent }) + this.cover,
    });
    this.opening = this.unassigned.computeRoomInLastMonth();
  }

  public coverOverspending(): void {
    for (const line of this.lines) {
      if (line.available >= 0) {
        continue;
      }
      this.give({
        month: this.startMonth,
        categoryId: line.id,
        want: -line.available,
        reason: { kind: 'overspend', overspent: -line.available },
      });
      this.categories.clearBalance(line.id);
    }
    this.unassigned.leaveUncovered(this.cover - this.assigned);
  }

  public fundPayPeriods(payDays: readonly IsoDate[]): void {
    const { today, maxPeriods = MAX_PERIODS } = this.input;
    let planned = this.startMonth;
    let start: IsoDate | undefined = today;
    while (start !== undefined && this.unassigned.hasAny() && this.periods.length < maxPeriods) {
      const from: IsoDate = start;
      const next = payDays.find((day) => day > from);
      const end = hasText(next) ? addDays(next, -1) : findLastDayOfMonth(from);
      const period = { start: from, end, month: findPeriodMonth(from, end) };
      this.periods.push(period);
      this.fundBills(period);
      for (const month of listMonths(planned, period.month)) {
        this.fundMonthsTargets(month);
      }
      planned = addMonths(period.month, 1);

      const monthsAhead = this.unassigned.hasAny() ? listMonths(planned, getMonthOf(end)) : [];
      for (const month of monthsAhead) {
        this.fundShortTargets(month, end);
      }
      start = next;
    }
  }

  private give({ month, categoryId, want, reason }: GiveInput): void {
    const amount = Math.min(want, this.unassigned.computeRoomIn(month));
    this.assigned += amount;
    this.unassigned.take(month, amount);
    this.steps.push({ month, categoryId, amount, reason });
    this.categories.give({ month, categoryId, amount });
  }

  private fundBills({ start, end }: AutoBudgetPeriod): void {
    for (let day = start; day <= end && this.unassigned.hasAny(); day = addDays(day, 1)) {
      const month = getMonthOf(day);
      if (!this.categories.isWalkedTo(month)) {
        this.categories.walkTo(month);

        this.putBackTakenOut(month);
      }
      const bills = this.bills.get(day) ?? [];
      for (const bill of bills) {
        this.fundBill(month, bill);
      }
    }
  }

  private fundBill(month: Month, { name, date, categoryId, cost }: Bill): void {
    const had = this.categories.computeBalanceOf(categoryId);
    if (cost > had) {
      this.give({ month, categoryId, want: cost - had, reason: { kind: 'payment', name, date, cost, had: Math.max(had, 0) } });
    }
    this.categories.payBill({ month, categoryId, cost });
  }

  private putBackTakenOut(month: Month): void {
    for (const { id } of this.lines) {
      const had = this.categories.computeAssignedBeforePlan(month, id);
      if (had >= 0) {
        continue;
      }
      const rule = this.categories.findTargetFor(id, month)?.rule;
      if (rule) {
        this.putBackForTarget({ month, categoryId: id, rule, had });
        continue;
      }
      const overspent = -this.categories.computeBalanceOf(id);
      if (overspent > 0) {
        this.give({ month, categoryId: id, want: overspent, reason: { kind: 'overspend', overspent, ahead: true } });
      }
    }
  }

  private putBackForTarget({ month, categoryId, rule, had }: { month: Month; categoryId: string; rule: TargetRule; had: Minor }): void {
    const { isSnoozedIn, computeGivenUpIn } = this.categories.buildFundingOf(month, categoryId);
    const isSnoozed = isSnoozedIn(month);
    const stillWanted = had + computeGivenUpIn(month);
    if (stillWanted < 0) {
      this.give({
        month,
        categoryId,
        want: -stillWanted,
        reason: { kind: 'target', rule, goal: 0, had: stillWanted, ...(isSnoozed && { snoozed: isSnoozed }) },
      });
    }
  }

  private listTargetsIn(month: Month): FundedTarget[] {
    if (!this.categories.hasReached(month)) {
      return [];
    }
    return this.lines.flatMap(({ id }) => {
      const found = this.categories.findTargetFor(id, month);
      return found ? { categoryId: id, ...found, funding: this.categories.buildFundingOf(month, id) } : [];
    });
  }

  private fundMonthsTargets(month: Month): void {
    const targets = this.listTargetsIn(month);
    this.fundEachTimeDue({ month, targets });
    for (const target of targets) {
      this.fundMonthsShare(month, target);
    }
  }

  private fundShortTargets(month: Month, until: IsoDate): void {
    this.fundEachTimeDue({ month, targets: this.listTargetsIn(month), until });
  }

  private fundEachTimeDue({ month, targets, until }: { month: Month; targets: readonly FundedTarget[]; until?: IsoDate }): void {
    const times = targets
      .filter(({ rule }) => isShortTarget(rule))
      .flatMap((target) =>
        buildTargetMonth({ rule: target.rule, setIn: target.setIn, month, funding: target.funding }).dates.map((date, index) => ({
          target,
          date,
          count: index + 1,
        })),
      )
      .toSorted((first, second) => first.date.localeCompare(second.date));
    for (const { target, date, count } of times) {
      if (until !== undefined && date > until) {
        return;
      }
      const { categoryId, rule, setIn, funding } = target;

      const { need, funded } = buildTargetMonth({ rule, setIn, month, funding });
      const goal = Math.min(rule.amount * count, need);
      if (goal <= funded) {
        continue;
      }
      const reason = { kind: 'target', date, rule, goal, had: funded, ...buildGivenUpReason(funding, month) } as const;
      this.give({ month, categoryId, want: goal - funded, reason });
    }
  }

  private fundMonthsShare(month: Month, { categoryId, rule, setIn, funding }: FundedTarget): void {
    const isSnoozed = funding.isSnoozedIn(month);
    if (!isSnoozed && isShortTarget(rule)) {
      return;
    }
    const { need, funded, progress } = buildTargetMonth({ rule, setIn, month, funding });

    const want = Math.min(need - funded, progress ? Math.max(progress.total - progress.saved, 0) : Infinity);
    if (want > 0) {
      this.give({
        month,
        categoryId,
        want,
        reason: {
          kind: 'target',
          rule,
          goal: need,
          had: funded,
          ...(isSnoozed && { snoozed: isSnoozed }),
          ...buildGivenUpReason(funding, month),
        },
      });
    }
  }
}
