import { computeBudget, listLinesOf } from '#src/budget/compute-budget.ts';
import { sumByMonthAndCategory } from '#src/budget/sum-assignments.ts';
import { findTargetIn } from '#src/budget/target-in.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { compareText, groupBy } from '#src/collections.ts';
import { requirePresent } from '#src/lookup.ts';
import { sum, type Minor } from '#src/money.ts';
import { getMonthOf, listMonths, type IsoDate, type Month } from '#src/month.ts';
import type { Assignment, BudgetCategoryLine, CategoryTarget } from '#src/types.ts';

export interface TargetChange {
  categoryId: string;
  amount: Minor;
}

export interface TargetChangesInput {
  budget: BudgetInput;
  changes: readonly TargetChange[];
  today: IsoDate;
}

export interface TargetChangePlan {
  moves: Assignment[];
  short: Minor;
}

export interface TargetChangeSummary {
  months: { month: Month; takenBack: Minor; added: Minor }[];
  short: Minor;
  fromLater: { month: Month; amount: Minor }[];
}

const listChangedTargets = ({ budget: { targets }, changes }: TargetChangesInput, month: Month): CategoryTarget[] =>
  changes.map(({ categoryId, amount }) => ({ ...requirePresent(findTargetIn({ targets, categoryId, month })), month, amount }));

function applyChanges(input: TargetChangesInput): BudgetInput {
  const { budget, changes } = input;
  const month = getMonthOf(input.today);
  const changed = new Set(changes.map(({ categoryId }) => categoryId));
  return {
    ...budget,
    targets: [...budget.targets, ...listChangedTargets(input, month)],
    givenUp: (budget.givenUp ?? []).filter((each) => each.month !== month || !changed.has(each.categoryId)),
  };
}

function listFundedMonths({ budget, today }: TargetChangesInput): Month[] {
  const current = getMonthOf(today);
  const last = requirePresent([current, ...budget.assignments.map(({ month }) => month)].toSorted(compareText).at(-1));
  return listMonths(current, last);
}

const computeNeed = (line: BudgetCategoryLine): Minor => requirePresent(line.target);

class TargetChangePlanner {
  public readonly moves: Assignment[] = [];
  public short: Minor = 0;
  private readonly current: Month;
  private readonly months: Month[];
  private readonly changed: BudgetInput;

  public constructor(private readonly input: TargetChangesInput) {
    this.current = getMonthOf(input.today);
    this.months = listFundedMonths(input);
    this.changed = applyChanges(input);
  }

  public takeBackExcess(): void {
    for (const month of this.months) {
      for (const { before, now } of this.listChangedLines(month)) {
        const need = computeNeed(now);
        const excess = Math.min(now.targetFunded - need, computeNeed(before) - need, now.assigned, now.available);
        this.move({ month, categoryId: now.id, amount: -Math.max(excess, 0) });
      }
    }
  }

  public fundIncreases(canTakeFromLater: boolean): void {
    for (const month of this.months) {
      for (const { before, now } of this.listChangedLines(month)) {
        const wasFunded = before.targetFunded >= computeNeed(before) && (month === this.current || before.assigned > 0);
        const need = computeNeed(now);
        const missing = wasFunded ? Math.max(Math.min(need - now.targetFunded, need - computeNeed(before)), 0) : 0;
        if (canTakeFromLater) {
          this.takeFromLater(month, missing - this.computeRoomIn(month));
        }
        const added = Math.min(missing, this.computeRoomIn(month));
        this.move({ month, categoryId: now.id, amount: added });
        this.short += missing - added;
      }
    }
  }

  private takeFromLater(month: Month, wanted: Minor): void {
    let left = wanted;
    const furthestFirst = this.months.filter((each) => each > month).toReversed();
    for (const later of furthestFirst) {
      const lines = this.listOtherLines(later).toReversed();
      for (const { id: categoryId, assigned, available } of lines) {
        const taken = Math.max(Math.min(assigned, available, left), 0);
        this.move({ month: later, categoryId, amount: -taken });
        left -= taken;
      }
    }
  }

  private move(move: Assignment): void {
    if (move.amount !== 0) {
      this.moves.push(move);
    }
  }

  private readLines(input: BudgetInput, month: Month): BudgetCategoryLine[] {
    return listLinesOf(computeBudget({ input, month, current: this.current }));
  }

  private readBudgetNow(): BudgetInput {
    return { ...this.changed, assignments: [...this.changed.assignments, ...this.moves] };
  }

  private computeRoomIn(month: Month): Minor {
    return Math.max(computeBudget({ input: this.readBudgetNow(), month, current: this.current }).readyToAssign, 0);
  }

  private isChanged(id: string): boolean {
    return this.input.changes.some(({ categoryId }) => categoryId === id);
  }

  private listOtherLines(month: Month): BudgetCategoryLine[] {
    return this.readLines(this.readBudgetNow(), month).filter(({ id }) => !this.isChanged(id));
  }

  private listChangedLines(month: Month): { before: BudgetCategoryLine; now: BudgetCategoryLine }[] {
    const before = new Map(this.readLines(this.input.budget, month).map((line) => [line.id, line]));
    return this.readLines(this.readBudgetNow(), month)
      .filter(({ id }) => this.isChanged(id))
      .map((now) => ({ before: requirePresent(before.get(now.id)), now }));
  }
}

export function planTargetChanges({ canTakeFromLater, ...input }: TargetChangesInput & { canTakeFromLater: boolean }): TargetChangePlan {
  const planner = new TargetChangePlanner(input);
  planner.takeBackExcess();
  planner.fundIncreases(canTakeFromLater);
  return { moves: sumByMonthAndCategory(planner.moves), short: planner.short };
}

const sumWhere = (moves: readonly Assignment[], isWanted: (amount: Minor) => boolean): Minor =>
  Math.abs(sum(moves.map(({ amount }) => amount).filter((amount) => isWanted(amount))));

const groupByMonth = (moves: readonly Assignment[]): [Month, Assignment[]][] =>
  [...groupBy(moves, ({ month }) => month)].toSorted(([first], [second]) => compareText(first, second));

function listFromLater(input: TargetChangesInput): TargetChangeSummary['fromLater'] {
  const changed = new Set(input.changes.map(({ categoryId }) => categoryId));
  const { moves } = planTargetChanges({ ...input, canTakeFromLater: true });
  const taken = moves.filter(({ categoryId }) => !changed.has(categoryId));
  return groupByMonth(taken).map(([month, own]) => ({ month, amount: sumWhere(own, (amount) => amount < 0) }));
}

export function summariseTargetChanges(input: TargetChangesInput): TargetChangeSummary {
  const { moves, short } = planTargetChanges({ ...input, canTakeFromLater: false });
  return {
    months: groupByMonth(moves).map(([month, own]) => ({
      month,
      takenBack: sumWhere(own, (amount) => amount < 0),
      added: sumWhere(own, (amount) => amount > 0),
    })),
    short,
    fromLater: short > 0 ? listFromLater(input) : [],
  };
}
