import type { Month } from '../month.ts';
import { ruleOf, type TargetRule } from '../targets.ts';
import type { CategoryTarget, TargetSnooze } from '../types.ts';

/** The target in force for a category in a month: the latest one set in or before it. */
export function targetIn(targets: readonly CategoryTarget[], categoryId: string, month: Month): CategoryTarget | null {
  let found: CategoryTarget | null = null;
  for (const target of targets) {
    if (target.categoryId === categoryId && target.month <= month && (found === null || target.month > found.month)) found = target;
  }
  return found;
}

/** What a category's target in a month asks for, or null when it has none or it was ended. */
export const ruleFrom = (target: CategoryTarget | null): TargetRule | null =>
  target?.amount != null ? ruleOf({ ...target, amount: target.amount }) : null;

/** Whether a category's target is snoozed in a month. */
export const isSnoozed = (snoozes: readonly TargetSnooze[] | undefined, categoryId: string, month: Month): boolean =>
  snoozes?.some((snooze) => snooze.categoryId === categoryId && snooze.month === month) ?? false;
