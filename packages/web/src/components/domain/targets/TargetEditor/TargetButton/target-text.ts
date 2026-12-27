import { isShortTarget, type Minor, type TargetRule } from '@budget/core';
import { describeTarget } from '#src/lib/describe-target.ts';
import { money, whole } from '#src/lib/format.ts';
import { shortTarget } from './short-target.ts';

export interface TargetTextInput {
  readonly rule: TargetRule;
  readonly snoozed: boolean;
  readonly toGo: Minor;
  readonly givenUp: Minor;
}

export function targetText({ rule, snoozed, toGo, givenUp }: TargetTextInput): string {
  const target = `Target ${describeTarget(rule)}`;
  if (snoozed) {
    return `${target} · snoozed this month`;
  }
  const stillAsked =
    toGo === 0 ? [] : [`${money(toGo)} ${isShortTarget(rule) ? 'to go' : 'to add this month'}`];
  const notAsked = givenUp === 0 ? [] : [`${money(givenUp)} given up this month`];
  return [target, ...stillAsked, ...notAsked].join(' · ');
}

export function shortTargetText({ rule, snoozed, toGo, givenUp }: TargetTextInput): string {
  if (snoozed) {
    return `${shortTarget(rule)} · snoozed`;
  }
  const stillAsked = toGo === 0 ? [] : [`${whole(toGo)} to go`];
  const notAsked = givenUp === 0 ? [] : [`${whole(givenUp)} given up`];
  return [shortTarget(rule), ...stillAsked, ...notAsked].join(' · ');
}
