import { isShortTarget, type Minor, type TargetRule } from '@budget/core';
import { describeTarget } from '../../../lib/describe-target.ts';
import { money } from '../../../lib/format.ts';

interface TargetTextInput {
  readonly rule: TargetRule | null;
  readonly snoozed: boolean;
  readonly toGo: Minor;
}

export function targetText({ rule, snoozed, toGo }: TargetTextInput): string {
  if (rule === null) {
    return 'Set target';
  }
  const target = `Target ${describeTarget(rule)}`;
  if (snoozed) {
    return `${target} · snoozed this month`;
  }
  if (toGo === 0) {
    return target;
  }
  return `${target} · ${money(toGo)} ${isShortTarget(rule) ? 'to go' : 'to add this month'}`;
}
