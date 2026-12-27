import { monthBalances } from '#src/budget/balances.ts';
import { hasText } from '#src/text.ts';
import { computeBudget, linesOf } from '#src/budget/compute-budget.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { LATE_DAYS } from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import { addDays, addMonths, monthOf, type IsoDate, type Month } from '#src/month.ts';
import { shares, unpaidPayments } from '#src/payments.ts';
import { isShortTarget, type TargetRule } from '#src/targets.ts';
import { addToTotal } from '#src/collections.ts';
import type { BudgetCategoryLine, BudgetMonth } from '#src/types.ts';
import { lastDayOfMonthWith, payDaysAfter } from './horizon.ts';
import { paymentsNeed } from './payments-need.ts';
import type { AutoBudgetInput, AutoBudgetStep } from './types.ts';

type OverfundedStep = AutoBudgetStep & { reason: { kind: 'overfunded' } };

function owedUntil(
  { schedules, paid, today }: AutoBudgetInput,
  until: IsoDate,
): Map<string, Minor> {
  const owed = new Map<string, Minor>();
  for (const schedule of schedules) {
    const unpaid = unpaidPayments({
      schedule,
      paid: paid.get(schedule.id) ?? [],
      from: addDays(today, -LATE_DAYS),
      to: until,
    });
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
  const { available: next } = monthBalances(budget, addMonths(month, 1));
  return (id) => (next.get(id) ?? 0) - Math.max(now.get(id) ?? 0, 0);
}

interface Surplus {
  categoryId: string;
  amount: Minor;
  rule: TargetRule | null;
  goal: Minor;
  had: Minor;
}

function surplusWithoutTarget(line: BudgetCategoryLine, need: Minor | null): Surplus[] {
  return need === null
    ? []
    : [
        {
          categoryId: line.id,
          amount: line.available - need,
          rule: null,
          goal: need,
          had: line.available,
        },
      ];
}

interface NeedWithoutTargetInput {
  needs: ReadonlyMap<string, Minor | null>;
  budget: BudgetInput;
  categoryId: string;
  month: Month;
}

function needWithoutTarget({
  needs,
  budget,
  categoryId,
  month,
}: NeedWithoutTargetInput): Minor | null {
  const isStartsLater = budget.targets.some(
    (target) => target.categoryId === categoryId && target.month > month && target.amount !== null,
  );
  const need = needs.get(categoryId);
  if (need !== undefined) {
    return need;
  }
  return isStartsLater ? null : 0;
}

interface SurplusesInput {
  input: AutoBudgetInput;
  nextPayDay: IsoDate | undefined;
  lines: readonly BudgetCategoryLine[];
}

function surpluses({ input, nextPayDay, lines }: SurplusesInput): Surplus[] {
  const { budget, today } = input;
  const month = monthOf(today);
  const monthEnd = lastDayOfMonthWith(today);
  const owed = owedUntil(
    input,
    hasText(nextPayDay) && nextPayDay > monthEnd ? addDays(nextPayDay, -1) : monthEnd,
  );
  const needs = paymentsNeed(input, ownNextMonth({ budget, month, lines }));
  return lines.flatMap((line): Surplus[] => {
    if (line.targetRule && isShortTarget(line.targetRule) && line.targetSnoozed) {
      return [];
    }
    if (!line.targetRule || !line.targetProgress) {
      return surplusWithoutTarget(
        line,
        needWithoutTarget({ needs, budget, categoryId: line.id, month }),
      );
    }
    const { saved, total } = line.targetProgress;
    const amount = Math.min(saved - total, line.available - (owed.get(line.id) ?? 0));
    return [{ categoryId: line.id, amount, rule: line.targetRule, goal: total, had: saved }];
  });
}

export function overfunded(
  input: AutoBudgetInput,
  nextPayDay: IsoDate | undefined,
): OverfundedStep[] {
  const month = monthOf(input.today);
  const lines = linesOf(computeBudget({ input: input.budget, month }));
  return surpluses({ input, nextPayDay, lines })
    .filter(({ amount }) => amount > 0)
    .map(({ categoryId, amount, ...why }) => ({
      month,
      categoryId,
      amount: -amount,
      reason: { kind: 'overfunded', ...why },
    }));
}

export function withSurplus(budget: BudgetMonth, input: AutoBudgetInput): BudgetMonth {
  if (budget.month !== monthOf(input.today)) {
    return budget;
  }
  const [nextPayDay] = payDaysAfter(input.schedules, input.today);
  const found = surpluses({ input, nextPayDay, lines: linesOf(budget) });
  const amounts = new Map(found.map(({ categoryId, amount }) => [categoryId, amount]));
  const groups = budget.groups.map((group) => ({
    ...group,
    categories: group.categories.map((line) => ({
      ...line,
      surplus: amounts.get(line.id) ?? null,
    })),
  }));
  return { ...budget, groups };
}

export function newlyOverfunded(
  input: AutoBudgetInput,
  before: { transactions: BudgetInput['transactions']; paid: AutoBudgetInput['paid'] },
): { categoryId: string; amount: Minor }[] {
  const [nextPayDay] = payDaysAfter(input.schedules, input.today);
  const earlier = {
    ...input,
    paid: before.paid,
    budget: { ...input.budget, transactions: before.transactions },
  };
  const already = new Set(overfunded(earlier, nextPayDay).map((step) => step.categoryId));
  return overfunded(input, nextPayDay)
    .filter((step) => !already.has(step.categoryId))
    .map((step) => ({ categoryId: step.categoryId, amount: -step.amount }));
}
