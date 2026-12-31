import { requirePresent, type TargetRule } from '@budget/core';
import { formatDate, formatWhole } from '#src/lib/format.ts';

const REPEATS = { weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' } as const;

export function getShortTarget(rule: TargetRule): string {
  const amount = formatWhole(rule.amount);
  if (rule.kind !== 'custom') {
    return `${amount} ${REPEATS[rule.kind]}`;
  }
  if (!rule.repeat) {
    return `${amount} by ${formatDate(requirePresent(rule.dueDate))}`;
  }
  const interval = rule.every === 1 ? rule.unit : `${String(rule.every)} ${rule.unit}s`;
  return `${amount} every ${interval}`;
}
