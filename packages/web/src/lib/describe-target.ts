import { requirePresent, computeDayOfMonth, LONGEST_MONTH_DAYS as LAST_DAY, type TargetRule, getValue } from '@budget/core';
import { formatMoneyAmount, formatDayMonth, formatDate } from './format.ts';
import { WEEKDAYS, computeWeekday } from '#src/components/domain/targets/TargetEditor/target-dates.ts';

const ORDINALS = new Intl.PluralRules('en-GB', { type: 'ordinal' });

const SUFFIXES: Record<Intl.LDMLPluralRule, string> = { zero: 'th', one: 'st', two: 'nd', few: 'rd', many: 'th', other: 'th' };

export const formatOrdinal = (day: number) => `${String(day)}${getValue(SUFFIXES, ORDINALS.select(day))}`;

export function describeTarget(rule: TargetRule): string {
  const amount = formatMoneyAmount(rule.amount);
  const due = rule.dueDate;
  switch (rule.kind) {
    case 'weekly': {
      return `${amount} every ${String(WEEKDAYS[computeWeekday(requirePresent(due))])}`;
    }
    case 'monthly': {
      const day = due === null ? LAST_DAY : computeDayOfMonth(due);
      return `${amount} by the ${day === LAST_DAY ? 'last day' : formatOrdinal(day)} of each month`;
    }
    case 'yearly': {
      return `${amount} by ${formatDayMonth(requirePresent(due))} each year`;
    }
    case 'custom': {
      if (!rule.repeat) {
        return `${amount} by ${formatDate(requirePresent(due))}`;
      }
      const interval = rule.every === 1 ? rule.unit : `${String(rule.every)} ${rule.unit}s`;
      return `${amount} every ${interval} from ${formatDate(requirePresent(due))}`;
    }
  }
}
