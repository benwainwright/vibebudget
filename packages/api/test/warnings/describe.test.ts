import type { BillAtRisk, BudgetCategoryLine } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { billsWarning, overspentWarning, uncategorisedWarning } from '#src/warnings/describe.ts';

const bill = (name: string, short: number) =>
  ({ categoryId: name.toLowerCase(), name, short }) as BillAtRisk;

const line = (name: string, available: number) =>
  ({ id: name.toLowerCase(), name, available }) as BudgetCategoryLine;

describe('a warning', () => {
  it('names one bill, or counts several', () => {
    expect(billsWarning([bill('Rent', 5000)])).toEqual({
      keys: ['rent'],
      title: 'A bill might bounce',
      body: 'Rent is £50.00 short. Tap to fund it.',
    });
    expect(billsWarning([bill('Rent', 5000), bill('Power', 100), bill('Gym', 200)])).toEqual({
      keys: ['rent', 'power', 'gym'],
      title: '3 bills might bounce',
      body: 'Rent is £50.00 short, Power is £1.00 short and Gym is £2.00 short. Tap to fund it.',
    });
  });

  it('names one overspent category, or counts several', () => {
    expect(overspentWarning([line('Food', -300)])).toMatchObject({
      title: 'Food is overspent',
      body: 'Food by £3.00. Tap to cover it.',
    });
    expect(overspentWarning([line('Food', -300), line('Fun', -100)])).toMatchObject({
      keys: ['food', 'fun'],
      title: '2 categories are overspent',
      body: 'Food by £3.00 and Fun by £1.00. Tap to cover it.',
    });
  });

  it('counts what needs a category', () => {
    expect(uncategorisedWarning(['a'])).toHaveProperty('title', '1 transaction needs a category');
    expect(uncategorisedWarning(['a', 'b'])).toHaveProperty(
      'title',
      '2 transactions need a category',
    );
  });
});
