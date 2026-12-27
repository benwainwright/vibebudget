import { describe, expect, it } from 'vitest';
import { type Condition, conditionsToQuery, isQueryTextMatch, type Matchable } from '#src/index.ts';

const tx = (overrides: Partial<Matchable> = {}): Matchable => ({
  accountId: 'acc-1',
  date: '2026-12-14',
  amount: -2599,
  payee: 'LONDIS 1234 LONDON',
  memo: 'Card payment',
  ...overrides,
});

const byId = (id: string) => id;

const isMatchForAll = (conditions: Condition[], transaction: Matchable) =>
  isQueryTextMatch({ text: conditionsToQuery(conditions, byId), item: transaction });
const isMatchForCondition = (condition: Condition, transaction: Matchable) =>
  isMatchForAll([condition], transaction);

const text = ({
  operator,
  value,
  field = 'payee',
}: {
  operator: 'contains' | 'is' | 'starts_with' | 'fuzzy';
  value: string;
  field?: 'payee' | 'memo' | 'either';
}): Condition => ({
  type: 'text',
  field,
  operator,
  value,
});

const amount = ({
  direction,
  min,
  max,
}: {
  direction: 'outflow' | 'inflow' | 'either';
  min: number | null;
  max: number | null;
}): Condition => ({
  type: 'amount',
  direction,
  min,
  max,
});

const name = (id: string) => (id === 'acc-1' ? 'Current account' : id);

describe('conditions as queries', () => {
  it('matches text in the payee, memo or either', () => {
    expect(isMatchForCondition(text({ operator: 'contains', value: 'londis' }), tx())).toBe(true);
    expect(isMatchForCondition(text({ operator: 'contains', value: 'card' }), tx())).toBe(false);
    expect(
      isMatchForCondition(text({ operator: 'contains', value: 'card', field: 'memo' }), tx()),
    ).toBe(true);
    expect(
      isMatchForCondition(text({ operator: 'contains', value: 'card', field: 'either' }), tx()),
    ).toBe(true);
    expect(
      isMatchForCondition(text({ operator: 'is', value: ' card  PAYMENT ', field: 'memo' }), tx()),
    ).toBe(true);
    expect(isMatchForCondition(text({ operator: 'is', value: 'londis' }), tx())).toBe(false);
    expect(isMatchForCondition(text({ operator: 'starts_with', value: 'londis 12' }), tx())).toBe(
      true,
    );
    expect(isMatchForCondition(text({ operator: 'starts_with', value: 'london' }), tx())).toBe(
      false,
    );
    expect(isMatchForCondition(text({ operator: 'fuzzy', value: 'lnodis' }), tx())).toBe(true);
  });

  it('matches the size and direction of the amount', () => {
    expect(isMatchForCondition(amount({ direction: 'outflow', min: 2000, max: 3000 }), tx())).toBe(
      true,
    );
    expect(isMatchForCondition(amount({ direction: 'outflow', min: 2000, max: 2500 }), tx())).toBe(
      false,
    );
    expect(isMatchForCondition(amount({ direction: 'outflow', min: 3000, max: null }), tx())).toBe(
      false,
    );
    expect(
      isMatchForCondition(
        amount({ direction: 'outflow', min: null, max: null }),
        tx({ amount: 100 }),
      ),
    ).toBe(false);
    expect(isMatchForCondition(amount({ direction: 'inflow', min: null, max: null }), tx())).toBe(
      false,
    );
    expect(
      isMatchForCondition(amount({ direction: 'inflow', min: 50, max: null }), tx({ amount: 100 })),
    ).toBe(true);
    expect(isMatchForCondition(amount({ direction: 'either', min: null, max: 2599 }), tx())).toBe(
      true,
    );
  });

  it('matches dates, days of the month and accounts', () => {
    expect(isMatchForCondition({ type: 'date', from: '2026-12-01', to: '2026-12-31' }, tx())).toBe(
      true,
    );
    expect(isMatchForCondition({ type: 'date', from: '2026-12-15', to: null }, tx())).toBe(false);
    expect(isMatchForCondition({ type: 'date', from: null, to: '2026-12-13' }, tx())).toBe(false);
    expect(isMatchForCondition({ type: 'date', from: null, to: null }, tx())).toBe(true);
    expect(isMatchForCondition({ type: 'day_of_month', from: 10, to: 20 }, tx())).toBe(true);
    expect(isMatchForCondition({ type: 'day_of_month', from: 15, to: 20 }, tx())).toBe(false);

    expect(
      isMatchForCondition({ type: 'day_of_month', from: 28, to: 3 }, tx({ date: '2026-12-30' })),
    ).toBe(true);
    expect(
      isMatchForCondition({ type: 'day_of_month', from: 28, to: 3 }, tx({ date: '2026-12-02' })),
    ).toBe(true);
    expect(isMatchForCondition({ type: 'day_of_month', from: 28, to: 3 }, tx())).toBe(false);
    expect(isMatchForCondition({ type: 'account', accountId: 'acc-1' }, tx())).toBe(true);
    expect(isMatchForCondition({ type: 'account', accountId: 'acc-2' }, tx())).toBe(false);
  });

  it('needs every condition, and an empty list matches nothing', () => {
    const conditions: Condition[] = [
      { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' },
      { type: 'amount', direction: 'outflow', min: 2000, max: 3000 },
    ];
    expect(isMatchForAll(conditions, tx())).toBe(true);
    expect(isMatchForAll(conditions, tx({ amount: -5000 }))).toBe(false);
    expect(isMatchForAll([], tx())).toBe(false);
  });

  it('turns a condition around with NOT, and joins them with AND before OR', () => {
    const londis: Condition = { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' };
    const tesco: Condition = {
      type: 'text',
      field: 'payee',
      operator: 'contains',
      value: 'tesco',
      join: 'or',
    };
    const small: Condition = { type: 'amount', direction: 'outflow', min: null, max: 1000 };
    expect(isMatchForAll([{ ...londis, not: true }], tx())).toBe(false);
    expect(isMatchForAll([{ ...londis, not: true }], tx({ payee: 'Tesco' }))).toBe(true);

    const conditions = [londis, tesco, small];
    expect(isMatchForAll(conditions, tx())).toBe(true);
    expect(isMatchForAll(conditions, tx({ payee: 'Tesco', amount: -500 }))).toBe(true);
    expect(isMatchForAll(conditions, tx({ payee: 'Tesco' }))).toBe(false);

    expect(isMatchForAll([{ ...tesco, not: true }], tx())).toBe(true);
  });

  it('writes each kind of condition as the query that does the same', () => {
    const query = (conditions: Condition[]) => conditionsToQuery(conditions, name);
    expect(
      query([{ type: 'text', field: 'either', operator: 'starts_with', value: 'Bee Barbers' }]),
    ).toBe('text ^ "Bee Barbers"');
    expect(query([{ type: 'amount', direction: 'outflow', min: 1500, max: 3000 }])).toBe(
      'direction = out and amount >= 15.00 and amount <= 30.00',
    );
    expect(query([{ type: 'amount', direction: 'inflow', min: 1199, max: 1199 }])).toBe(
      'direction = in and amount = 11.99',
    );
    expect(query([{ type: 'amount', direction: 'either', min: null, max: null }])).toBe(
      'amount >= 0',
    );
    expect(query([{ type: 'date', from: null, to: null }])).toBe('date >= 0001-01-01');
    expect(query([{ type: 'day_of_month', from: 5, to: 5 }])).toBe('day = 5');
    expect(query([{ type: 'day_of_month', from: 28, to: 3, not: true }])).toBe(
      'not (day >= 28 or day <= 3)',
    );
    expect(query([{ type: 'day_of_month', from: 1, to: 3, not: true }])).toBe(
      'not (day >= 1 and day <= 3)',
    );
    expect(query([{ type: 'account', accountId: 'acc-1', not: true }])).toBe(
      'not account = "Current account"',
    );
    expect(
      query([
        { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' },
        { type: 'text', field: 'memo', operator: 'is', value: 'x', join: 'or' },
        { type: 'amount', direction: 'either', min: 100, max: null },
      ]),
    ).toBe('payee ~~ londis or (memo = x and amount >= 1.00)');
    expect(conditionsToQuery([], byId)).toBe('');

    expect(isQueryTextMatch({ text: '', item: tx() })).toBe(false);
    expect(isQueryTextMatch({ text: 'payee = (', item: tx() })).toBe(false);

    expect(conditionsToQuery([{ type: 'account', accountId: 'acc-1' }], byId)).toBe(
      'account = acc-1',
    );
  });
});
