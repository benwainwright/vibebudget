import {
  type TargetRule,
  isShortTarget,
  type Month,
  type IsoDate,
  targetDates,
  addDays,
  addMonths,
  dayOfMonth,
  formatMonth,
} from '@budget/core';
import { ordinal } from '#src/lib/describe-target.ts';
import { money } from '#src/lib/format.ts';
import type { Step } from './types.ts';

export const isDueAgainInMonth = (rule: TargetRule) => isShortTarget(rule) && rule.unit !== 'month';

export const datesIn = (rule: TargetRule, month: Month): IsoDate[] =>
  targetDates({ rule, start: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) });

const MOST_DATES = 5;

export function describeMonth(rule: TargetRule, month: Month): string {
  const dates = datesIn(rule, month);
  const name = formatMonth(month).replace(/ \d{4}$/, '');
  const due =
    dates.length > MOST_DATES
      ? `${String(dates.length)} times in ${name}`
      : `on ${dates.map((date) => ordinal(dayOfMonth(date))).join(', ')} of ${name}`;
  return `${money(rule.amount * dates.length)} by the 1st of each month, due ${due}`;
}

export function joinWeeks(steps: Step[]): Step[] {
  const joined = new Map<string, Step>();
  for (const [index, step] of steps.entries()) {
    const { reason, month, categoryId, amount } = step;
    if (reason.kind !== 'target' || reason.snoozed || !isDueAgainInMonth(reason.rule)) {
      joined.set(String(index), step);
      continue;
    }
    const key = `${month}|${categoryId}`;
    const first = joined.get(key);
    const goal = reason.rule.amount * datesIn(reason.rule, month).length - (reason.givenUp ?? 0);
    joined.set(
      key,
      first
        ? { ...first, amount: first.amount + amount }
        : { ...step, reason: { ...reason, goal } },
    );
  }
  return Array.from(joined, ([, step]) => step);
}
