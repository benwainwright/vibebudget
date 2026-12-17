import { describe, expect, it } from 'vitest';
import { blankCondition, categoryName, describeCondition, describeConditions, firstProblem, moved } from '../src/conditions.ts';
import { ruleSchema } from '@budget/core';
import { account } from './harness.tsx';

const accounts = [account()] as never[];

describe('conditions', () => {
  it('starts each kind of condition with sensible values', () => {
    expect(blankCondition('text')).toEqual({ type: 'text', field: 'payee', operator: 'fuzzy', value: '' });
    expect(blankCondition('amount')).toEqual({ type: 'amount', direction: 'outflow', min: null, max: null });
    expect(blankCondition('date')).toEqual({ type: 'date', from: null, to: null });
    expect(blankCondition('day_of_month')).toEqual({ type: 'day_of_month', from: 1, to: 31 });
    expect(blankCondition('account', accounts)).toEqual({ type: 'account', accountId: 'acc-1' });
    expect(blankCondition('account')).toEqual({ type: 'account', accountId: '' });
  });

  it('describes conditions in plain English', () => {
    expect(describeCondition({ type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' }, [])).toBe(
      'Payee roughly matches “londis”',
    );
    expect(describeCondition({ type: 'text', field: 'either', operator: 'starts_with', value: 'x' }, [])).toBe(
      'Payee or memo starts with “x”',
    );
    expect(describeCondition({ type: 'amount', direction: 'outflow', min: 2000, max: 3000 }, [])).toBe(
      'Money out between £20.00 and £30.00',
    );
    expect(describeCondition({ type: 'amount', direction: 'inflow', min: 2000, max: null }, [])).toBe('Money in from £20.00');
    expect(
      describeConditions(
        [
          { type: 'text', field: 'payee', operator: 'is', value: 'a', join: 'or' },
          { type: 'text', field: 'payee', operator: 'is', value: 'b', not: true },
          { type: 'text', field: 'payee', operator: 'is', value: 'c', join: 'or' },
        ],
        [],
      ),
    ).toEqual(['Payee is “a”', 'Not: Payee is “b”', 'Or Payee is “c”']);
    expect(describeCondition({ type: 'amount', direction: 'either', min: null, max: 500 }, [])).toBe('Amount up to £5.00');
    expect(describeCondition({ type: 'amount', direction: 'either', min: null, max: null }, [])).toBe('Amount of any size');
    expect(describeCondition({ type: 'date', from: null, to: null }, [])).toBe('Any date');
    expect(describeCondition({ type: 'date', from: '2026-01-01', to: null }, [])).toBe('On or after 2026-01-01');
    expect(describeCondition({ type: 'date', from: null, to: '2026-01-01' }, [])).toBe('On or before 2026-01-01');
    expect(describeCondition({ type: 'date', from: '2026-01-01', to: '2026-02-01' }, [])).toBe('Between 2026-01-01 and 2026-02-01');
    expect(describeCondition({ type: 'day_of_month', from: 1, to: 2 }, [])).toBe('Between the 1st and 2nd of the month');
    expect(describeCondition({ type: 'day_of_month', from: 3, to: 4 }, [])).toBe('Between the 3rd and 4th of the month');
    expect(describeCondition({ type: 'day_of_month', from: 11, to: 12 }, [])).toBe('Between the 11th and 12th of the month');
    expect(describeCondition({ type: 'day_of_month', from: 13, to: 21 }, [])).toBe('Between the 13th and 21st of the month');
    expect(describeCondition({ type: 'day_of_month', from: 22, to: 23 }, [])).toBe('Between the 22nd and 23rd of the month');
    expect(describeCondition({ type: 'account', accountId: 'acc-1' }, accounts)).toBe('In Current');
    expect(describeCondition({ type: 'account', accountId: 'gone' }, accounts)).toBe('In a deleted account');
  });

  it('names categories, including the reserved ones', () => {
    const categories = [{ id: 'rent', groupId: 'g', name: 'Rent', sortOrder: 1, hidden: false, potId: null }];
    expect(categoryName(null, categories)).toBe('No category');
    expect(categoryName('income', categories)).toBe('Ready to Assign');
    expect(categoryName('transfer:cash', categories, [{ id: 'cash', name: 'Cash' } as never])).toBe('Transfer: Cash');
    expect(categoryName('transfer:gone', categories)).toBe('Transfer: another account');
    expect(categoryName('transfer', categories)).toBe('Transfer between accounts');
    expect(categoryName('rent', categories)).toBe('Rent');
    expect(categoryName('gone', categories)).toBe('Unknown category');
  });

  it('moves items and reports the first schema problem', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(firstProblem(ruleSchema.safeParse({ name: 'x', conditions: [], categoryId: 'c' }))).toBe('Add at least one condition');
    expect(
      firstProblem(ruleSchema.safeParse({ name: 'x', conditions: [{ type: 'account', accountId: 'a' }], categoryId: 'c' })),
    ).toBeNull();
  });
});
