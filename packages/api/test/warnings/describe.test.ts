import type { BillAtRisk, BudgetCategoryLine } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { describeBills, describeOverspentWarning, describePrices, describeUncategorised } from '#src/warnings/describe.ts';

const bill = (name: string, short: number) => ({ categoryId: name.toLowerCase(), name, short }) as BillAtRisk;

const line = (name: string, available: number) => ({ id: name.toLowerCase(), name, available }) as BudgetCategoryLine;

describe('a warning', () => {
  it('names one bill, or counts several', () => {
    expect(describeBills([bill('Rent', 5000)])).toEqual({
      keys: ['rent'],
      title: 'Bills at risk',
      body: 'Rent is £50.00 short. Tap to fund it.',
    });
    expect(describeBills([bill('Rent', 5000), bill('Power', 100), bill('Gym', 200)])).toEqual({
      keys: ['rent', 'power', 'gym'],
      title: 'Bills at risk',
      body: 'Rent is £50.00 short, Power is £1.00 short and Gym is £2.00 short. Tap to fund it.',
    });
  });

  it('names one overspent category, or counts several', () => {
    expect(describeOverspentWarning([line('Food', -300)])).toMatchObject({
      title: 'Food is overspent',
      body: 'Food by £3.00. Tap to cover it.',
    });
    expect(describeOverspentWarning([line('Food', -300), line('Fun', -100)])).toMatchObject({
      keys: ['food', 'fun'],
      title: '2 categories are overspent',
      body: 'Food by £3.00 and Fun by £1.00. Tap to cover it.',
    });
  });

  it('names each payment that has gone up', () => {
    const rise = { was: -1099, now: -1299, since: '2026-12-03', yearly: 2400 };
    const netflix = { id: 'netflix', name: 'Netflix', rise };
    expect(describePrices([netflix])).toEqual({
      keys: ['price:netflix:-1299'],
      title: '1 payment has gone up',
      body: 'Netflix went from £10.99 to £12.99. Tap to update it.',
    });
    expect(describePrices([netflix, { ...netflix, id: 'gym', name: 'Gym' }])).toMatchObject({
      title: '2 payments have gone up',
      body: 'Netflix went from £10.99 to £12.99 and Gym went from £10.99 to £12.99. Tap to update them.',
    });
  });

  it('counts what needs a category', () => {
    expect(describeUncategorised(['a'])).toHaveProperty('title', '1 transaction needs a category');
    expect(describeUncategorised(['a', 'b'])).toHaveProperty('title', '2 transactions need a category');
  });
});
