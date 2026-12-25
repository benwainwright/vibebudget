import type { Minor } from '../money.ts';
import { addMonths, type Month } from '../month.ts';
import { isShortTarget, leftoverCounts, targetMonth, type TargetMonth, type TargetRule } from '../targets.ts';
import type { BudgetCategoryLine, Category, CategoryTarget } from '../types.ts';
import type { MonthBalances } from './balances.ts';
import type { Ledger } from './ledger.ts';
import { likelyNeed } from './likely-need.ts';
import { isSnoozed, ruleFrom, targetIn } from './target-in.ts';
import type { BudgetInput } from './types.ts';

/** The month a budget is worked out for, and what's known of it. */
export interface MonthView {
  input: BudgetInput;
  month: Month;
  /** The month today is in. */
  current: Month;
  ledger: Ledger;
  balances: MonthBalances;
}

/** What the target needs of a month still to come, once the months before it have been given what they ask for. */
function likelyTarget({ input, month, current, ledger, balances }: MonthView, categoryId: string, rule: TargetRule | null): Minor | null {
  if (rule === null || month <= current || isShortTarget(rule)) return null;
  return likelyNeed(input, categoryId, month, current, {
    opening: Math.max(balances.opening.get(categoryId) ?? 0, 0),
    assignedIn: (other) => ledger.assignedIn(other, categoryId),
    activityIn: (other) => ledger.activityIn(other, categoryId),
  });
}

function targetNeed({ input, month, ledger }: MonthView, set: CategoryTarget | null, leftover: Minor): TargetMonth | null {
  const rule = ruleFrom(set);
  if (set === null || rule === null) return null;
  return targetMonth(rule, set.month, month, {
    assignedIn: (earlier) => ledger.assignedIn(earlier, set.categoryId),
    leftover,
    snoozedIn: (other) => isSnoozed(input.snoozes, set.categoryId, other),
  });
}

type TargetFields = Pick<
  BudgetCategoryLine,
  'target' | 'targetFunded' | 'targetLikely' | 'targetProgress' | 'targetRule' | 'targetSetHere' | 'targetBefore' | 'targetSnoozed'
>;

function targetFields(view: MonthView, categoryId: string, set: CategoryTarget | null, leftover: Minor): TargetFields {
  const { input, month } = view;
  const rule = ruleFrom(set);
  const need = targetNeed(view, set, leftover);
  const setHere = set?.month === month;
  return {
    target: need?.need ?? null,
    targetFunded: need?.funded ?? 0,
    targetLikely: likelyTarget(view, categoryId, rule),
    targetProgress: need?.progress ?? null,
    targetRule: rule,
    targetSetHere: setHere,
    targetBefore: setHere ? ruleFrom(targetIn(input.targets, categoryId, addMonths(month, -1))) : null,
    targetSnoozed: rule !== null && isSnoozed(input.snoozes, categoryId, month),
  };
}

/** A category as the budget shows it, before its scheduled payments are added. */
export function categoryLine(view: MonthView, { id, name, hidden }: Category): BudgetCategoryLine {
  const { input, month, current, ledger, balances } = view;
  const available = balances.available.get(id) as Minor;
  const assigned = ledger.assignedIn(month, id);
  const activity = ledger.activityIn(month, id);
  const leftover = available - assigned - activity;
  const set = targetIn(input.targets, id, month);
  const counts = leftoverCounts(ruleFrom(set), month, current, ledger.activityIn(current, id) < 0);
  return {
    id,
    name,
    hidden,
    ...targetFields(view, id, set, counts ? leftover : 0),
    assigned,
    activity,
    available,
    leftoverNotCounted: counts ? 0 : leftover,
    scheduled: [],
    billsShort: 0,
  };
}
