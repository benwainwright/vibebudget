import { isShortTarget, type Minor, type TargetRule } from '@budget/core';
import { describeTarget } from '#src/lib/describe-target.ts';
import { formatMoneyAmount, formatWhole } from '#src/lib/format.ts';
import { getShortTarget } from './short-target.ts';

export interface TargetTextInput {
  readonly rule: TargetRule;
  readonly snoozed: boolean;
  readonly toGo: Minor;
  readonly givenUp: Minor;
}

export function describeTargetText({ rule, snoozed, toGo, givenUp }: TargetTextInput): string {
  const target = `Target ${describeTarget(rule)}`;
  if (snoozed) {
    return `${target} · snoozed this month`;
  }
  const stillAsked = toGo === 0 ? [] : [`${formatMoneyAmount(toGo)} ${isShortTarget(rule) ? 'to go' : 'to add this month'}`];
  const notAsked = givenUp === 0 ? [] : [`${formatMoneyAmount(givenUp)} given up this month`];
  return [target, ...stillAsked, ...notAsked].join(' · ');
}

export function describeShortTargetText({ rule, snoozed, toGo, givenUp }: TargetTextInput): string {
  if (snoozed) {
    return `${getShortTarget(rule)} · snoozed`;
  }
  const stillAsked = toGo === 0 ? [] : [`${formatWhole(toGo)} to go`];
  const notAsked = givenUp === 0 ? [] : [`${formatWhole(givenUp)} given up`];
  return [getShortTarget(rule), ...stillAsked, ...notAsked].join(' · ');
}
