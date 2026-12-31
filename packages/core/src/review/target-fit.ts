import { Ledger } from '#src/budget/ledger.ts';
import { findTargetIn, isSnoozed, toRule } from '#src/budget/target-in.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { requirePresent } from '#src/lookup.ts';
import type { RecurringTransaction } from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import { addMonths, getMonthOf, listMonths, type IsoDate, type Month } from '#src/month.ts';
import type { TargetRule } from '#src/targets.ts';
import type { Category } from '#src/types.ts';
import { MONTHS_PER_YEAR } from '#src/units.ts';

export interface TargetSuggestion {
  categoryId: string;
  name: string;
  kind: 'low' | 'high';
  rule: TargetRule;
  suggested: Minor;
  spent: { month: Month; amount: Minor }[];
}

export interface ReviewInput {
  budget: BudgetInput;
  schedules: readonly RecurringTransaction[];
  today: IsoDate;
}

const MONTHS_COMPARED = 3;
const NEAREST: Minor = 500;
const LEEWAY = 0.1;
const WEEKS_PER_YEAR = 52;

function findTimesAMonth({ repeat, every, unit }: TargetRule): number | null {
  if (!repeat || every !== 1) {
    return null;
  }
  if (unit === 'week') {
    return WEEKS_PER_YEAR / MONTHS_PER_YEAR;
  }
  return unit === 'month' ? 1 : null;
}

const listMonthsCompared = (today: IsoDate): Month[] => {
  const current = getMonthOf(today);
  return listMonths(addMonths(current, -MONTHS_COMPARED), addMonths(current, -1));
};

const roundUp = (amount: number): Minor => Math.ceil(amount / NEAREST) * NEAREST;

interface FitInput {
  rule: TargetRule;
  times: number;
  amounts: readonly Minor[];
}

function findBetterFit({ rule, times, amounts }: FitInput): Pick<TargetSuggestion, 'kind' | 'suggested'> | null {
  const asked = rule.amount * times;
  const sorted = amounts.toSorted((first, second) => first - second);
  const typical = requirePresent(sorted.at(Math.floor(sorted.length / 2)));
  if (typical > asked * (1 + LEEWAY)) {
    return { kind: 'low', suggested: roundUp(typical / times) };
  }
  const dearest = requirePresent(sorted.at(-1));
  const suggested = roundUp(dearest / times);
  const isHigh = rule.mode === 'refill' && dearest > 0 && dearest < asked * (1 - LEEWAY) && suggested < rule.amount;
  return isHigh ? { kind: 'high', suggested } : null;
}

const isPaidOnSchedule = (schedules: ReviewInput['schedules'], categoryId: string): boolean =>
  schedules.some((schedule) => schedule.categoryId === categoryId && (schedule.amount === null || schedule.amount < 0));

function findRuleToReview({ budget, schedules, today }: ReviewInput, { id, hidden }: Category): TargetRule | null {
  const current = getMonthOf(today);
  const isChangedSince = budget.targets.some(({ categoryId, month }) => categoryId === id && month >= current);
  const wasSnoozed = listMonthsCompared(today).some((month) => isSnoozed({ snoozes: budget.snoozes, categoryId: id, month }));
  if (hidden || isChangedSince || wasSnoozed || isPaidOnSchedule(schedules, id)) {
    return null;
  }
  return toRule(findTargetIn({ targets: budget.targets, categoryId: id, month: current }));
}

interface SuggestInput {
  input: ReviewInput;
  ledger: Ledger;
  category: Category;
}

function suggestTarget({ input, ledger, category }: SuggestInput): TargetSuggestion | null {
  const { id: categoryId, name } = category;
  const rule = findRuleToReview(input, category);
  const times = rule && findTimesAMonth(rule);
  if (rule === null || times === null) {
    return null;
  }
  const spent = listMonthsCompared(input.today).map((month) => ({
    month,
    amount: Math.max(0 - ledger.computeActivityIn(month, categoryId) - ledger.computeCashActivityIn(month, categoryId), 0),
  }));
  const fit = findBetterFit({ rule, times, amounts: spent.map(({ amount }) => amount) });
  return fit && { categoryId, name, rule, spent, ...fit };
}

export function listTargetSuggestions(input: ReviewInput): TargetSuggestion[] {
  const { budget, today } = input;
  const first = requirePresent(listMonthsCompared(today)[0]);
  if (budget.assignments.every(({ month }) => month > first)) {
    return [];
  }
  const ledger = new Ledger(budget, getMonthOf(today));
  return budget.categories.map((category) => suggestTarget({ input, ledger, category })).filter((each) => each !== null);
}
