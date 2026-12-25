import { describe, expect, it } from 'vitest';
import { conditionsToQuery, matchesQueryText, type Condition, type Matchable } from './index.ts';

const tx = (overrides: Partial<Matchable> = {}): Matchable => ({
  accountId: 'acc-1',
  date: '2026-12-14',
  amount: -2599,
  payee: 'LONDIS 1234 LONDON',
  memo: 'Card payment',
  ...overrides,
});

// Conditions are converted to queries, which must match just what they did.
const matchesAll = (conditions: Condition[], transaction: Matchable) => matchesQueryText(conditionsToQuery(conditions), transaction);
const matchesCondition = (condition: Condition, transaction: Matchable) => matchesAll([condition], transaction);

describe('conditions as queries', () => {
  const text = (
    operator: 'contains' | 'is' | 'starts_with' | 'fuzzy',
    value: string,
    field: 'payee' | 'memo' | 'either' = 'payee',
  ): Condition => ({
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

  it('turns a condition around with NOT, and joins them with AND before OR', () => {
    const londis: Condition = { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' };
    const tesco: Condition = { type: 'text', field: 'payee', operator: 'contains', value: 'tesco', join: 'or' };
    const small: Condition = { type: 'amount', direction: 'outflow', min: null, max: 1000 };
    expect(matchesAll([{ ...londis, not: true }], tx())).toBe(false);
    expect(matchesAll([{ ...londis, not: true }], tx({ payee: 'Tesco' }))).toBe(true);
    // Londis, or a small Tesco shop: AND binds tighter.
    const conditions = [londis, tesco, small];
    expect(matchesAll(conditions, tx())).toBe(true);
    expect(matchesAll(conditions, tx({ payee: 'Tesco', amount: -500 }))).toBe(true);
    expect(matchesAll(conditions, tx({ payee: 'Tesco' }))).toBe(false);
    // A join on the first condition means nothing.
    expect(matchesAll([{ ...tesco, not: true }], tx())).toBe(true);
  });

  it('writes each kind of condition as the query that does the same', () => {
    const name = (id: string) => (id === 'acc-1' ? 'Current account' : id);
    const query = (conditions: Condition[]) => conditionsToQuery(conditions, name);
    expect(query([{ type: 'text', field: 'either', operator: 'starts_with', value: 'Bee Barbers' }])).toBe('text ^ "Bee Barbers"');
    expect(query([{ type: 'amount', direction: 'outflow', min: 1500, max: 3000 }])).toBe(
      'direction = out and amount >= 15.00 and amount <= 30.00',
    );
    expect(query([{ type: 'amount', direction: 'inflow', min: 1199, max: 1199 }])).toBe('direction = in and amount = 11.99');
    expect(query([{ type: 'amount', direction: 'either', min: null, max: null }])).toBe('amount >= 0');
    expect(query([{ type: 'date', from: null, to: null }])).toBe('date >= 0001-01-01');
    expect(query([{ type: 'day_of_month', from: 5, to: 5 }])).toBe('day = 5');
    expect(query([{ type: 'day_of_month', from: 28, to: 3, not: true }])).toBe('not (day >= 28 or day <= 3)');
    expect(query([{ type: 'day_of_month', from: 1, to: 3, not: true }])).toBe('not (day >= 1 and day <= 3)');
    expect(query([{ type: 'account', accountId: 'acc-1', not: true }])).toBe('not account = "Current account"');
    expect(
      query([
        { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' },
        { type: 'text', field: 'memo', operator: 'is', value: 'x', join: 'or' },
        { type: 'amount', direction: 'either', min: 100, max: null },
      ]),
    ).toBe('payee ~~ londis or (memo = x and amount >= 1.00)');
    expect(conditionsToQuery([])).toBe('');
    // A query that's empty or doesn't read matches nothing.
    expect(matchesQueryText('', tx())).toBe(false);
    expect(matchesQueryText('payee = (', tx())).toBe(false);
    // Accounts are known by id when there's no name for them.
    expect(conditionsToQuery([{ type: 'account', accountId: 'acc-1' }])).toBe('account = acc-1');
  });
});
