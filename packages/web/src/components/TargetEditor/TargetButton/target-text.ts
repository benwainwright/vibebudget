import { isShortTarget, type Minor, type TargetRule } from '@budget/core';
import { describeTarget } from '#src/lib/describe-target.ts';
import { money } from '#src/lib/format.ts';

interface TargetTextInput {
  readonly rule: TargetRule | null;
  readonly snoozed: boolean;
  readonly toGo: Minor;
  readonly givenUp: Minor;
}

export function targetText({ rule, snoozed, toGo, givenUp }: TargetTextInput): string {
  if (rule === null) {
    return 'Set target';
  }
  const target = `Target ${describeTarget(rule)}`;
  if (snoozed) {
    return `${target} · snoozed this month`;
  }
  const stillAsked = toGo === 0 ? [] : [`${money(toGo)} ${isShortTarget(rule) ? 'to go' : 'to add this month'}`];
  const notAsked = givenUp === 0 ? [] : [`${money(givenUp)} given up this month`];
  return [target, ...stillAsked, ...notAsked].join(' · ');
}
