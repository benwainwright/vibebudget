import {
  type TargetRule,
  isShortTarget,
  type Month,
  type IsoDate,
  listTargetDates,
  addDays,
  addMonths,
  computeDayOfMonth,
  formatMonth,
} from '@budget/core';
import { formatOrdinal } from '#src/lib/describe-target.ts';
import { formatMoneyAmount } from '#src/lib/format.ts';
import type { Step } from './types.ts';

export const isDueAgainInMonth = (rule: TargetRule) => isShortTarget(rule) && rule.unit !== 'month';

export const listDatesIn = (rule: TargetRule, month: Month): IsoDate[] =>
  listTargetDates({ rule, start: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) });

const MOST_DATES = 5;

export function getDueDates(dates: readonly IsoDate[], month: Month): string {
  const name = formatMonth(month).replace(/ \d{4}$/, '');
  return dates.length > MOST_DATES
    ? `due ${String(dates.length)} times in ${name}`
    : `due on ${dates.map((date) => formatOrdinal(computeDayOfMonth(date))).join(', ')} of ${name}`;
}

export function describeMonth(rule: TargetRule, month: Month): string {
  const dates = listDatesIn(rule, month);
  return `${formatMoneyAmount(rule.amount * dates.length)} by the 1st of each month, ${getDueDates(dates, month)}`;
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
    const goal = reason.rule.amount * listDatesIn(reason.rule, month).length - (reason.givenUp ?? 0);
    joined.set(key, first ? { ...first, amount: first.amount + amount } : { ...step, reason: { ...reason, goal } });
  }
  return Array.from(joined, ([, step]) => step);
}
