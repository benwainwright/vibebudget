import type { TargetRule } from '@budget/core';
import { money, formatDate } from './format.ts';
import { WEEKDAYS, weekday, LAST_DAY } from '../components/TargetEditor/target-dates.ts';

export const ordinal = (day: number) =>
  `${String(day)}${day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'}`;

export function describeTarget(rule: TargetRule): string {
  const amount = money(rule.amount);
  const due = rule.dueDate;
  switch (rule.kind) {
    case 'weekly': {
      return `${amount} every ${String(WEEKDAYS[weekday(due as string)])}`;
    }
    case 'monthly': {
      const day = due === null ? LAST_DAY : Number(due.slice(8));
      return `${amount} by the ${day === LAST_DAY ? 'last day' : ordinal(day)} of each month`;
    }
    case 'yearly': {
      return `${amount} by ${formatDate(due as string).replace(/ \d{4}$/, '')} each year`;
    }
    case 'custom': {
      if (!rule.repeat) return `${amount} by ${formatDate(due as string)}`;
      const unit = rule.unit + (rule.every === 1 ? '' : 's');
      return `${amount} every ${rule.every === 1 ? '' : `${String(rule.every)} `}${unit} from ${formatDate(due as string)}`;
    }
  }
}
