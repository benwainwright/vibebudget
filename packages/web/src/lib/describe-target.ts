import { dayOfMonth, LONGEST_MONTH_DAYS as LAST_DAY, type TargetRule, valueFor } from '@budget/core';
import { money, formatDate } from './format.ts';
import { WEEKDAYS, weekday } from '#src/components/TargetEditor/target-dates.ts';

const ORDINALS = new Intl.PluralRules('en-GB', { type: 'ordinal' });

const SUFFIXES: Record<Intl.LDMLPluralRule, string> = { zero: 'th', one: 'st', two: 'nd', few: 'rd', many: 'th', other: 'th' };

export const ordinal = (day: number) => `${String(day)}${valueFor(SUFFIXES, ORDINALS.select(day))}`;

export function describeTarget(rule: TargetRule): string {
  const amount = money(rule.amount);
  const due = rule.dueDate;
  switch (rule.kind) {
    case 'weekly': {
      return `${amount} every ${String(WEEKDAYS[weekday(due as string)])}`;
    }
    case 'monthly': {
      const day = due === null ? LAST_DAY : dayOfMonth(due);
      return `${amount} by the ${day === LAST_DAY ? 'last day' : ordinal(day)} of each month`;
    }
    case 'yearly': {
      return `${amount} by ${formatDate(due as string).replace(/ \d{4}$/, '')} each year`;
    }
    case 'custom': {
      if (!rule.repeat) {
        return `${amount} by ${formatDate(due as string)}`;
      }
      const interval = rule.every === 1 ? rule.unit : `${String(rule.every)} ${rule.unit}s`;
      return `${amount} every ${interval} from ${formatDate(due as string)}`;
    }
  }
}
