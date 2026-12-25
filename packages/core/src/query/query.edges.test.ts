import { describe, expect, it } from 'vitest';
import { dateBounds, similarPayments, parseQuery, parseRuleStatement } from '../index.ts';
import { matchesQueryText } from './index.ts';

describe('queries', () => {
  const item = { accountId: 'a', date: '2026-12-10', amount: -1000, payee: 'Shop', memo: '', categoryId: null, recurringId: null };
  const names = {
    accounts: new Map([['a', 'Current']]),
    categories: new Map([['food', 'Food']]),
    schedules: new Map([['s', 'Gym']]),
  };
  const matches = (query: string, fields: object = {}) => matchesQueryText(query, { ...item, ...fields }, names);
  const reads = (query: string) => parseQuery(query).ok;

  it('draws the line exactly at the amount', () => {
    expect(['amount < 10', 'amount > 10', 'amount <= 10', 'amount >= 10'].map((query) => matches(query))).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(['amount < 10.01', 'amount > 9.99', 'amount <= 9.99', 'amount >= 10.01'].map((query) => matches(query))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('finds what a transfer came with, and says what has no category or schedule', () => {
    expect(matches('payee = Joe', { payee: 'Transfer', originalPayee: 'Joe' })).toBe(true);
    expect(matches('schedule = none')).toBe(true);
    expect(matches('schedule = none', { recurringId: 's' })).toBe(false);
    expect(matches('schedule != none', { recurringId: 's' })).toBe(true);
    expect(matches('schedule != none')).toBe(false);
    expect(matches('category != none')).toBe(false);
    expect(matches('category != none', { categoryId: 'food' })).toBe(true);
    // "None" is only a word when it isn't is or isn't.
    expect(matches('category ~ none')).toBe(false);
    expect(matches('schedule ~ none')).toBe(false);
    // With no category there's no name to look in, not an empty one.
    expect(matches('category ^ ""')).toBe(false);
  });

  it('takes a whole value or none of it', () => {
    expect(['day = 1', 'day = 31', 'month = 2026-10', 'amount = 1,234.5'].map(reads)).toEqual([true, true, true, true]);
    expect(
      [
        'day = 0',
        'day = 123',
        'day = "x1"',
        'day = "1x"',
        'month = 12026-10',
        'month = 2026-101',
        'month = 2026-1a',
        'date = 2026-12-011',
      ].map(reads),
    ).toEqual([false, false, false, false, false, false, false, false]);
    expect(['amount = 12x', 'amount = x12', 'amount = 1.234', 'date = "last 3 weeks ago"', 'date = "last"'].map(reads)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(
      ['date = " last 12 weeks "', 'date = last 12 weeks', 'date = next week', 'date >= tomorrow', 'date = yesterday'].map(reads),
    ).toEqual([true, true, true, true, true]);
  });

  it('points at the order by that a rule can’t have', () => {
    const text = 'set category = x where payee ~ a order by date';
    expect(parseRuleStatement(text)).toMatchObject({ ok: false, error: { start: text.indexOf('order'), end: text.indexOf('order') + 5 } });
  });
});

describe('queries, at their edges', () => {
  it('takes the latest of several first days', () => {
    expect(dateBounds('date >= 2026-12-01 and date >= 2026-12-10 and date <= 2026-12-31 and date <= 2026-12-20')).toEqual({
      from: '2026-12-10',
      to: '2026-12-20',
    });
  });

  it('writes one for payments like some seen, from the smallest to the largest, whichever way they go', () => {
    expect(similarPayments(' Shop ', [-2000, -1000])).toBe('payee ~~ Shop and direction = out and amount >= 9.00 and amount <= 22.00');
    expect(similarPayments(' ', [1000])).toBe('direction = in and amount >= 9.00 and amount <= 11.00');
  });

  it('counts only up to three figures in a relative date', () => {
    expect([parseQuery('date = last 999 days').ok, parseQuery('date = last 1000 days').ok]).toEqual([true, false]);
  });
});
