import type { Minor, TargetKind } from '@budget/core';
import { formatMoneyAmount } from '#src/lib/format.ts';

export function listModeOptions(kind: TargetKind, amount: Minor | null) {
  const shown = amount === null ? '' : formatMoneyAmount(Math.abs(amount));
  const per = kind === 'weekly' ? '/week' : '';
  return [
    {
      value: 'add' as const,
      label: kind === 'custom' ? `Set aside ${shown}` : `Set aside another ${shown}${per}`,
      help: 'For bills, subscriptions and saving over time. Leftover money stays on top.',
    },
    {
      value: 'refill' as const,
      label: `Refill up to ${shown}${per}`,
      help: 'For fuel, fun money and eating out. Leftover money counts towards the next one.',
    },
  ];
}

export function describeModeLabel(kind: TargetKind) {
  if (kind === 'custom') {
    return 'I want to';
  }
  return kind === 'yearly' ? 'Next year I want to' : 'Next month I want to';
}
