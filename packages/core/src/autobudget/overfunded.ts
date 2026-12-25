import { computeBudget, linesOf, type BudgetInput } from '../budget/index.ts';
import { LATE_DAYS } from '../matching.ts';
import type { Minor } from '../money.ts';
import { addDays, addMonths, monthOf, type IsoDate, type Month } from '../month.ts';
import { shares, unpaidPayments } from '../payments.ts';
import { isShortTarget } from '../targets.ts';
import { addToTotal } from '../collections.ts';
import type { BudgetCategoryLine } from '../types.ts';
import { lastDayOfMonthWith, payDaysAfter } from './horizon.ts';
import { paymentsNeed } from './payments-need.ts';
import type { AutoBudgetInput, AutoBudgetStep } from './types.ts';

type OverfundedStep = AutoBudgetStep & { reason: { kind: 'overfunded' } };

/** What each category's unpaid payments up to a day come to, late ones included. */
function owedUntil({ schedules, paid, today }: AutoBudgetInput, until: IsoDate): Map<string, Minor> {
  const owed = new Map<string, Minor>();
  for (const schedule of schedules) {
    const unpaid = unpaidPayments(schedule, paid.get(schedule.id) ?? [], addDays(today, -LATE_DAYS), until);
    for (const { categoryId, amount } of unpaid.flatMap((payment) => shares(schedule, payment))) {
      if (categoryId !== null && amount !== null && amount < 0) addToTotal(owed, categoryId, -amount);
    }
  }
  return owed;
}

/** What each category has next month that isn't left over from this one; overspending isn't left over. */
function ownNextMonth(budget: BudgetInput, month: Month, lines: readonly BudgetCategoryLine[]): (categoryId: string) => Minor {
  const now = new Map(lines.map((line) => [line.id, line.available]));
  const next = new Map(linesOf(computeBudget(budget, addMonths(month, 1), month)).map((line) => [line.id, line.available]));
  return (id) => (next.get(id) ?? 0) - Math.max(now.get(id) ?? 0, 0);
}

/** Gives back what a category without a target has past what its payments need. */
function spareWithoutTarget(line: BudgetCategoryLine, month: Month, need: Minor | null): OverfundedStep[] {
  if (need === null || line.available <= need) return [];
  const reason = { kind: 'overfunded' as const, rule: null, goal: need, had: line.available };
  return [{ month, categoryId: line.id, amount: need - line.available, reason }];
}

/** What a category without a target needs: its payments, or nothing without any. Null when that can't be told. */
function needWithoutTarget(needs: ReadonlyMap<string, Minor | null>, budget: BudgetInput, categoryId: string, month: Month): Minor | null {
  const startsLater = budget.targets.some((target) => target.categoryId === categoryId && target.month > month && target.amount !== null);
  if (needs.has(categoryId)) return needs.get(categoryId) as Minor | null;
  return startsLater ? null : 0;
}

/**
 * What each overfunded category can give back to Ready to Assign this month.
 * A category is overfunded when it has more towards its target than the
 * target asks for in all, so saving ahead for a longer target isn't.
 *
 * It only gives back money it still has, and keeps enough for its unpaid
 * scheduled payments, late ones included, due before the next pay day or by
 * the end of the month, whichever is later.
 *
 * One without a target is overfunded when it has more than its scheduled
 * payments still need (see `paymentsNeed`): a payment you've cancelled, say,
 * or one that came to less than was set aside. Without payments either, it
 * needs nothing, so it gives back all it has. It's only left alone when a
 * payment's amount isn't known, or when it has no payments and its target
 * starts in a later month. Hiding a category makes no difference.
 */
export function overfunded(input: AutoBudgetInput, nextPayDay: IsoDate | undefined): OverfundedStep[] {
  const { budget, today } = input;
  const month = monthOf(today);
  const monthEnd = lastDayOfMonthWith(today);
  const owed = owedUntil(input, nextPayDay && nextPayDay > monthEnd ? addDays(nextPayDay, -1) : monthEnd);
  const lines = linesOf(computeBudget(budget, month));
  const needs = paymentsNeed(input, ownNextMonth(budget, month, lines));
  return lines.flatMap((line): OverfundedStep[] => {
    // One that comes round at least monthly, snoozed, asks for nothing this month, but what's there is still for it.
    if (line.targetRule && isShortTarget(line.targetRule) && line.targetSnoozed) return [];
    if (!line.targetRule || !line.targetProgress) {
      return spareWithoutTarget(line, month, needWithoutTarget(needs, budget, line.id, month));
    }
    const { saved, total } = line.targetProgress;
    const spare = Math.min(saved - total, line.available - (owed.get(line.id) ?? 0));
    if (spare <= 0) return [];
    const reason = { kind: 'overfunded' as const, rule: line.targetRule, goal: total, had: saved };
    return [{ month, categoryId: line.id, amount: -spare, reason }];
  });
}

/**
 * The categories new transactions have left overfunded, and what each can
 * spare: a refund, say, or a bill that came to less than was set aside for it.
 *
 * `before` is what the ledger held before them. Everything else, such as what's
 * assigned and the targets, is as it is now, so a change you make never counts,
 * nor does a category that was overfunded already.
 */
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
