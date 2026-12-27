import { formatDate } from '#src/lib/format.ts';
import { type TargetRule } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { describeTarget } from '#src/lib/describe-target.ts';
import { days, whole } from '#src/lib/format.ts';
import { categoryName, frequencyLabel } from '#src/lib/labels.ts';
import { evaluateMoneyInput } from '#src/lib/money-input.ts';

const rule = (changes: Partial<TargetRule>): TargetRule => ({
  amount: 1050,
  kind: 'monthly',
  mode: 'add',
  dueDate: '2026-12-22',
  repeat: true,
  every: 1,
  unit: 'month',
  ...changes,
});

describe('describing a target', () => {
  it('says when a monthly one is due', () => {
    expect(describeTarget(rule({}))).toBe('£10.50 by the 22nd of each month');
    expect(describeTarget(rule({ dueDate: null }))).toBe('£10.50 by the last day of each month');
    expect(describeTarget(rule({ dueDate: '2026-12-31' }))).toBe(
      '£10.50 by the last day of each month',
    );
  });

  it('says when the others are due', () => {
    expect(describeTarget(rule({ kind: 'weekly' }))).toBe('£10.50 every Tuesday');
    expect(describeTarget(rule({ kind: 'yearly' }))).toBe('£10.50 by 22 Dec each year');
    expect(describeTarget(rule({ kind: 'custom', repeat: false }))).toBe(
      `£10.50 by ${formatDate('2026-12-22')}`,
    );
    expect(describeTarget(rule({ kind: 'custom' }))).toBe(
      `£10.50 every month from ${formatDate('2026-12-22')}`,
    );
    expect(describeTarget(rule({ kind: 'custom', every: 3 }))).toBe(
      `£10.50 every 3 months from ${formatDate('2026-12-22')}`,
    );
  });
});

describe('words for amounts, days and repeats', () => {
  it('leaves off pence only when there are none', () => {
    expect([whole(1000), whole(1050), whole(100_000)]).toEqual(['£10', '£10.50', '£1,000']);
  });

  it('counts one day as a day', () => {
    expect([days(0), days(1), days(2)]).toEqual(['0 days', '1 day', '2 days']);
  });

  it('names a repeat', () => {
    expect([
      frequencyLabel('monthly'),
      frequencyLabel('every 1 weeks'),
      frequencyLabel('every 3 months'),
    ]).toEqual(['Monthly', 'Every week', 'Every 3 months']);
  });

  it('names the account a transfer goes to', () => {
    const accounts = [
      { id: 'cash', name: 'Cash' },
      { id: 'isa', name: 'ISA' },
    ] as never;
    expect(categoryName({ categoryId: 'transfer:isa', categories: [], accounts })).toBe(
      'Transfer: ISA',
    );
  });
});

describe('working out a typed amount', () => {
  it('does sums, and adds to what’s there when it starts with a sign', () => {
    expect(evaluateMoneyInput('£1,200.50', 999)).toBe(120_050);
    expect(evaluateMoneyInput('10+5*2-1/4', 999)).toBe(1975);
    expect(evaluateMoneyInput('+5', 1000)).toBe(1500);
    expect(evaluateMoneyInput('-5', 1000)).toBe(500);
    expect(evaluateMoneyInput(' ', 1000)).toBe(0);
  });

  it('refuses what isn’t a sum', () => {
    for (const text of ['ten', '5+', '5+ten', '1.2.3', '5/0', '1e3']) {
      expect(evaluateMoneyInput(text, 1000)).toBeNull();
    }
  });
});
