import { computeBudget, linesOf } from '#src/budget/compute-budget.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { LATE_DAYS } from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import { addDays, addMonths, monthOf, type IsoDate, type Month } from '#src/month.ts';
import { shares, unpaidPayments } from '#src/payments.ts';
import { isShortTarget } from '#src/targets.ts';
import { addToTotal } from '#src/collections.ts';
import type { BudgetCategoryLine } from '#src/types.ts';
import { lastDayOfMonthWith, payDaysAfter } from './horizon.ts';
import { paymentsNeed } from './payments-need.ts';
import type { AutoBudgetInput, AutoBudgetStep } from './types.ts';

type OverfundedStep = AutoBudgetStep & { reason: { kind: 'overfunded' } };

function owedUntil({ schedules, paid, today }: AutoBudgetInput, until: IsoDate): Map<string, Minor> {
  const owed = new Map<string, Minor>();
  for (const schedule of schedules) {
    const unpaid = unpaidPayments({ schedule, paid: paid.get(schedule.id) ?? [], from: addDays(today, -LATE_DAYS), to: until });
    const parts = unpaid.flatMap((payment) => shares(schedule, payment));
    for (const { categoryId, amount } of parts) {
      if (categoryId !== null && amount !== null && amount < 0) {
        addToTotal({ totals: owed, key: categoryId, amount: -amount });
      }
    }
  }
  return owed;
}

interface OwnNextMonthInput {
  budget: BudgetInput;
  month: Month;
  lines: readonly BudgetCategoryLine[];
}

function ownNextMonth({ budget, month, lines }: OwnNextMonthInput): (categoryId: string) => Minor {
  const now = new Map(lines.map((line) => [line.id, line.available]));
  const nextMonth = addMonths(month, 1);
  const next = new Map(
    linesOf(computeBudget({ input: budget, month: nextMonth, current: month })).map((line) => [line.id, line.available]),
  );
  return (id) => (next.get(id) ?? 0) - Math.max(now.get(id) ?? 0, 0);
}

function spareWithoutTarget({ line, month, need }: { line: BudgetCategoryLine; month: Month; need: Minor | null }): OverfundedStep[] {
  if (need === null || line.available <= need) {
    return [];
  }
  const reason = { kind: 'overfunded' as const, rule: null, goal: need, had: line.available };
  return [{ month, categoryId: line.id, amount: need - line.available, reason }];
}

interface NeedWithoutTargetInput {
  needs: ReadonlyMap<string, Minor | null>;
  budget: BudgetInput;
  categoryId: string;
  month: Month;
}

function needWithoutTarget({ needs, budget, categoryId, month }: NeedWithoutTargetInput): Minor | null {
  const isStartsLater = budget.targets.some((target) => target.categoryId === categoryId && target.month > month && target.amount !== null);
  if (needs.has(categoryId)) {
    return needs.get(categoryId) as Minor | null;
  }
  return isStartsLater ? null : 0;
}

export function overfunded(input: AutoBudgetInput, nextPayDay: IsoDate | undefined): OverfundedStep[] {
  const { budget, today } = input;
  const month = monthOf(today);
  const monthEnd = lastDayOfMonthWith(today);
  const owed = owedUntil(input, nextPayDay && nextPayDay > monthEnd ? addDays(nextPayDay, -1) : monthEnd);
  const lines = linesOf(computeBudget({ input: budget, month }));
  const needs = paymentsNeed(input, ownNextMonth({ budget, month, lines }));
  return lines.flatMap((line): OverfundedStep[] => {
    if (line.targetRule && isShortTarget(line.targetRule) && line.targetSnoozed) {
      return [];
    }
    if (!line.targetRule || !line.targetProgress) {
      return spareWithoutTarget({ line, month, need: needWithoutTarget({ needs, budget, categoryId: line.id, month }) });
    }
    const { saved, total } = line.targetProgress;
    const spare = Math.min(saved - total, line.available - (owed.get(line.id) ?? 0));
    if (spare <= 0) {
      return [];
    }
    const reason = { kind: 'overfunded' as const, rule: line.targetRule, goal: total, had: saved };
    return [{ month, categoryId: line.id, amount: -spare, reason }];
  });
}

export function newlyOverfunded(
  input: AutoBudgetInput,
  before: { transactions: BudgetInput['transactions']; paid: AutoBudgetInput['paid'] },
): { categoryId: string; amount: Minor }[] {
  const [nextPayDay] = payDaysAfter(input.schedules, input.today);
  const earlier = { ...input, paid: before.paid, budget: { ...input.budget, transactions: before.transactions } };
  const already = new Set(overfunded(earlier, nextPayDay).map((step) => step.categoryId));
  return overfunded(input, nextPayDay)
    .filter((step) => !already.has(step.categoryId))
    .map((step) => ({ categoryId: step.categoryId, amount: -step.amount }));
}
