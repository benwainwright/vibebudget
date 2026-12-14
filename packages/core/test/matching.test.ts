import { describe, expect, it } from 'vitest';
import {
  addPeriod,
  automate,
  conditionSchema,
  fuzzyIncludes,
  matchesAll,
  matchesCondition,
  recurringSchema,
  ruleSchema,
  substringDistance,
  type Condition,
  type Matchable,
  type RecurringTransaction,
  type Rule,
} from '../src/index.ts';

const tx = (overrides: Partial<Matchable> = {}): Matchable => ({
  accountId: 'acc-1',
  date: '2026-12-14',
  amount: -2599,
  payee: 'LONDIS 1234 LONDON',
  memo: 'Card payment',
  ...overrides,
});

describe('fuzzy matching', () => {
  it('measures the edits to the closest run of characters', () => {
    expect(substringDistance('londis1234', 'londis')).toBe(0);
    expect(substringDistance('londs1234', 'londis')).toBe(1);
    expect(substringDistance('abc', 'xyz')).toBe(3);
  });

  it('ignores case, spacing and punctuation, and allows typos in longer words', () => {
    expect(fuzzyIncludes('LONDIS-1234 LDN', 'londis')).toBe(true);
    expect(fuzzyIncludes('Tesco Express', 'tescoexpress')).toBe(true);
    expect(fuzzyIncludes('NETFLX.COM', 'netflix')).toBe(true);
    expect(fuzzyIncludes('SAINSBURYS', 'sainsbury’s')).toBe(true);
    expect(fuzzyIncludes('foo bar', 'fob')).toBe(false);
    expect(fuzzyIncludes('Amazon', 'netflix')).toBe(false);
  });
});

describe('matchesCondition', () => {
  const text = (operator: 'contains' | 'is' | 'starts_with' | 'fuzzy', value: string, field: 'payee' | 'memo' | 'either' = 'payee'): Condition => ({
    type: 'text',
    field,
    operator,
    value,
  });

  it('matches text in the payee, memo or either', () => {
    expect(matchesCondition(text('contains', 'londis'), tx())).toBe(true);
    expect(matchesCondition(text('contains', 'card'), tx())).toBe(false);
    expect(matchesCondition(text('contains', 'card', 'memo'), tx())).toBe(true);
    expect(matchesCondition(text('contains', 'card', 'either'), tx())).toBe(true);
    expect(matchesCondition(text('is', ' card  PAYMENT ', 'memo'), tx())).toBe(true);
    expect(matchesCondition(text('is', 'londis'), tx())).toBe(false);
    expect(matchesCondition(text('starts_with', 'londis 12'), tx())).toBe(true);
    expect(matchesCondition(text('starts_with', 'london'), tx())).toBe(false);
    expect(matchesCondition(text('fuzzy', 'lnodis'), tx())).toBe(true);
  });

  it('matches the size and direction of the amount', () => {
    const amount = (direction: 'outflow' | 'inflow' | 'either', min: number | null, max: number | null): Condition => ({
      type: 'amount',
      direction,
      min,
      max,
    });
    expect(matchesCondition(amount('outflow', 2000, 3000), tx())).toBe(true);
    expect(matchesCondition(amount('outflow', 2000, 2500), tx())).toBe(false);
    expect(matchesCondition(amount('outflow', 3000, null), tx())).toBe(false);
    expect(matchesCondition(amount('outflow', null, null), tx({ amount: 100 }))).toBe(false);
    expect(matchesCondition(amount('inflow', null, null), tx())).toBe(false);
    expect(matchesCondition(amount('inflow', 50, null), tx({ amount: 100 }))).toBe(true);
    expect(matchesCondition(amount('either', null, 2599), tx())).toBe(true);
  });

  it('matches dates, days of the month and accounts', () => {
    expect(matchesCondition({ type: 'date', from: '2026-12-01', to: '2026-12-31' }, tx())).toBe(true);
    expect(matchesCondition({ type: 'date', from: '2026-12-15', to: null }, tx())).toBe(false);
    expect(matchesCondition({ type: 'date', from: null, to: '2026-12-13' }, tx())).toBe(false);
    expect(matchesCondition({ type: 'date', from: null, to: null }, tx())).toBe(true);
    expect(matchesCondition({ type: 'day_of_month', from: 10, to: 20 }, tx())).toBe(true);
    expect(matchesCondition({ type: 'day_of_month', from: 15, to: 20 }, tx())).toBe(false);
    // 28th to the 3rd wraps over the end of the month.
    expect(matchesCondition({ type: 'day_of_month', from: 28, to: 3 }, tx({ date: '2026-12-30' }))).toBe(true);
    expect(matchesCondition({ type: 'day_of_month', from: 28, to: 3 }, tx({ date: '2026-12-02' }))).toBe(true);
    expect(matchesCondition({ type: 'day_of_month', from: 28, to: 3 }, tx())).toBe(false);
    expect(matchesCondition({ type: 'account', accountId: 'acc-1' }, tx())).toBe(true);
    expect(matchesCondition({ type: 'account', accountId: 'acc-2' }, tx())).toBe(false);
  });

  it('needs every condition, and an empty list matches nothing', () => {
    const conditions: Condition[] = [
      { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' },
      { type: 'amount', direction: 'outflow', min: 2000, max: 3000 },
    ];
    expect(matchesAll(conditions, tx())).toBe(true);
    expect(matchesAll(conditions, tx({ amount: -5000 }))).toBe(false);
    expect(matchesAll([], tx())).toBe(false);
  });
});

describe('addPeriod', () => {
  it('steps by weeks, months, quarters and years, clamping month ends', () => {
    expect(addPeriod('2026-12-28', 'weekly')).toBe('2027-01-04');
    expect(addPeriod('2026-12-28', 'fortnightly')).toBe('2027-01-11');
    expect(addPeriod('2027-01-31', 'monthly')).toBe('2027-02-28');
    expect(addPeriod('2026-12-15', 'monthly')).toBe('2027-01-15');
    expect(addPeriod('2026-11-30', 'quarterly')).toBe('2027-02-28');
    expect(addPeriod('2028-02-29', 'yearly')).toBe('2029-02-28');
  });
});

describe('automate', () => {
  const londis: Condition = { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' };
  const small: Condition = { type: 'amount', direction: 'outflow', min: null, max: 1000 };
  const rule = (id: string, categoryId: string, conditions: Condition[], enabled = true): Rule => ({
    id,
    name: id,
    sortOrder: 0,
    enabled,
    conditions,
    categoryId,
  });
  const series = (id: string, categoryId: string | null, conditions: Condition[]): RecurringTransaction => ({
    id,
    name: id,
    frequency: 'monthly',
    categoryId,
    conditions,
    sortOrder: 0,
  });

  it('uses the first enabled rule that matches', () => {
    const rules = [rule('off', 'x', [londis], false), rule('small', 'snacks', [londis, small]), rule('shop', 'groceries', [londis])];
    expect(automate(tx(), rules, [])).toEqual({ categoryId: 'groceries', recurringId: null });
    expect(automate(tx({ amount: -500 }), rules, [])).toEqual({ categoryId: 'snacks', recurringId: null });
    expect(automate(tx({ payee: 'Tesco' }), rules, [])).toEqual({ categoryId: null, recurringId: null });
  });

  it('lets a recurring transaction claim a match, and its category beats the rules', () => {
    const rules = [rule('shop', 'groceries', [londis])];
    expect(automate(tx(), rules, [series('weekly-shop', 'bills', [londis])])).toEqual({
      categoryId: 'bills',
      recurringId: 'weekly-shop',
    });
    expect(automate(tx(), rules, [series('weekly-shop', null, [londis])])).toEqual({
      categoryId: 'groceries',
      recurringId: 'weekly-shop',
    });
  });
});

describe('condition schemas', () => {
  it('checks each kind of condition', () => {
    expect(conditionSchema.safeParse({ type: 'text', field: 'payee', operator: 'fuzzy', value: ' foo ' }).data).toEqual({
      type: 'text',
      field: 'payee',
      operator: 'fuzzy',
      value: 'foo',
    });
    expect(conditionSchema.safeParse({ type: 'text', field: 'payee', operator: 'fuzzy', value: ' ' }).success).toBe(false);
    expect(conditionSchema.safeParse({ type: 'amount', direction: 'outflow', min: 2000, max: 3000 }).success).toBe(true);
    expect(conditionSchema.safeParse({ type: 'amount', direction: 'outflow', min: 3000, max: 2000 }).success).toBe(false);
    expect(conditionSchema.safeParse({ type: 'amount', direction: 'outflow', min: null, max: 2000 }).success).toBe(true);
    expect(conditionSchema.safeParse({ type: 'date', from: '2026-12-02', to: '2026-12-01' }).success).toBe(false);
    expect(conditionSchema.safeParse({ type: 'date', from: null, to: '2026-12-01' }).success).toBe(true);
    expect(conditionSchema.safeParse({ type: 'day_of_month', from: 28, to: 3 }).success).toBe(true);
    expect(conditionSchema.safeParse({ type: 'day_of_month', from: 0, to: 3 }).success).toBe(false);
    expect(conditionSchema.safeParse({ type: 'account', accountId: 'a' }).success).toBe(true);
  });

  it('needs at least one condition, and fills in defaults', () => {
    expect(ruleSchema.safeParse({ name: 'x', conditions: [], categoryId: 'c' }).success).toBe(false);
    const conditions = [{ type: 'account', accountId: 'a' }];
    expect(ruleSchema.parse({ name: 'x', conditions, categoryId: 'c' }).enabled).toBe(true);
    expect(recurringSchema.parse({ name: 'Rent', frequency: 'monthly', conditions }).categoryId).toBeNull();
  });
});
