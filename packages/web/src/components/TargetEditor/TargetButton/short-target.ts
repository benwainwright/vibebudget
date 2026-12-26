import { required, type TargetRule } from '@budget/core';
import { formatDate, whole } from '#src/lib/format.ts';

const REPEATS = { weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' } as const;

export function shortTarget(rule: TargetRule): string {
  const amount = whole(rule.amount);
  if (rule.kind !== 'custom') {
    return `${amount} ${REPEATS[rule.kind]}`;
  }
  if (!rule.repeat) {
    return `${amount} by ${formatDate(required(rule.dueDate))}`;
  }
  const interval = rule.every === 1 ? rule.unit : `${String(rule.every)} ${rule.unit}s`;
  return `${amount} every ${interval}`;
}
