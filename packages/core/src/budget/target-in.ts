import type { Month } from '#src/month.ts';
import { ruleOf, type TargetRule } from '#src/targets.ts';
import type { CategoryTarget, TargetSnooze } from '#src/types.ts';

interface TargetInInput {
  targets: readonly CategoryTarget[];
  categoryId: string;
  month: Month;
}

export function targetIn({ targets, categoryId, month }: TargetInInput): CategoryTarget | null {
  let found: CategoryTarget | null = null;
  for (const target of targets) {
    if (target.categoryId === categoryId && target.month <= month && (found === null || target.month > found.month)) {
      found = target;
    }
  }
  return found;
}

export const ruleFrom = (target: CategoryTarget | null): TargetRule | null =>
  target === null || target.amount === null ? null : ruleOf({ ...target, amount: target.amount });

interface IsSnoozedInput {
  snoozes: readonly TargetSnooze[] | undefined;
  categoryId: string;
  month: Month;
}

export const isSnoozed = ({ snoozes, categoryId, month }: IsSnoozedInput): boolean =>
  snoozes?.some((snooze) => snooze.categoryId === categoryId && snooze.month === month) ?? false;
