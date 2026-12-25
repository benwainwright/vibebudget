import type { Minor } from '../money.ts';
import { addMonths, monthRange, type Month } from '../month.ts';
import { targetMonth } from '../targets.ts';
import type { CategoryTarget } from '../types.ts';
import { isSnoozed, ruleFrom, targetIn } from './target-in.ts';
import type { BudgetInput } from './types.ts';

export interface CategoryHistory {
  opening: Minor;
  assignedIn: (month: Month) => Minor;
  activityIn: (month: Month) => Minor;
}

function askOf(
  { targets, snoozes }: BudgetInput,
  categoryId: string,
  month: Month,
  assignedIn: (month: Month) => Minor,
  leftover: Minor,
): { need: Minor; funded: Minor; due: Minor } {
  const set = targetIn(targets, categoryId, month);
  const rule = ruleFrom(set);
  if (rule === null) return { need: 0, funded: 0, due: 0 };
  const { need, funded, dates } = targetMonth(rule, (set as CategoryTarget).month, month, {
    assignedIn,
    leftover,
    snoozedIn: (other) => isSnoozed(snoozes, categoryId, other),
  });
  return { need, funded, due: rule.amount * dates.length };
}

export function likelyNeed(input: BudgetInput, categoryId: string, month: Month, current: Month, history: CategoryHistory): Minor {
  const given = new Map<Month, Minor>();
  const assignedIn = (earlier: Month) => given.get(earlier) ?? history.assignedIn(earlier);
  let leftover = history.opening;
  for (const each of monthRange(current, addMonths(month, -1))) {
    const { need, funded, due } = askOf(input, categoryId, each, assignedIn, leftover);
    const assigned = history.assignedIn(each) + Math.max(need - funded, 0);
    given.set(each, assigned);
    leftover = Math.max(leftover + assigned - Math.max(due, -history.activityIn(each)), 0);
  }
  return askOf(input, categoryId, month, assignedIn, leftover).need;
}
