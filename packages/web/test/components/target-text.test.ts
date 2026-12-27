import type { TargetRule } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { shortTargetText } from '#src/components/domain/targets/TargetEditor/TargetButton/target-text.ts';

const rule = (changes: object) =>
  ({
    kind: 'monthly',
    amount: 95_000,
    dueDate: '2027-03-01',
    repeat: true,
    every: 1,
    unit: 'month',
    ...changes,
  }) as TargetRule;

const text = (changes: object, rest: object = {}) =>
  shortTargetText({ rule: rule(changes), snoozed: false, toGo: 0, givenUp: 0, ...rest });

describe('shortTargetText', () => {
  it('says how much and how often', () => {
    expect(text({})).toBe('£950 monthly');
    expect(text({ kind: 'weekly', amount: 1250 })).toBe('£12.50 weekly');
    expect(text({ kind: 'yearly' })).toBe('£950 yearly');
    expect(text({ kind: 'custom' })).toBe('£950 every month');
    expect(text({ kind: 'custom', every: 3 })).toBe('£950 every 3 months');
    expect(text({ kind: 'custom', repeat: false })).toBe('£950 by 1 Mar 2027');
  });

  it('adds what’s left, what was given up, or that it’s snoozed', () => {
    expect(text({}, { toGo: 3300, givenUp: 1000 })).toBe('£950 monthly · £33 to go · £10 given up');
    expect(text({}, { snoozed: true, toGo: 3300 })).toBe('£950 monthly · snoozed');
  });
});
