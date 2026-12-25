import { type BudgetInput, INCOME_CATEGORY_ID, autoBudget } from '../index.ts';
import { describe, it, expect } from 'vitest';
import { target, budget, schedule, steps } from '../test/auto-budget.ts';

const plain = (extra: Partial<BudgetInput> = {}) =>
  budget({
    targets: [],
    assignments: [],
    transactions: [{ date: '2026-12-01', amount: 500_000, categoryId: INCOME_CATEGORY_ID }],
    ...extra,
  });

describe('bills and pay days around today', () => {
  const today = '2026-12-15';

  it('funds a late bill, rather than giving its money to the next one', () => {
    const bills = [
      schedule('Water', { amount: -5000, anchorDate: '2026-12-11', categoryId: 'subs' }),
      schedule('Netflix', { amount: -1000, anchorDate: '2026-12-20', categoryId: 'subs' }),
    ];
    const assignments = [{ month: '2026-12', categoryId: 'subs', amount: 2000 }];
    const result = autoBudget({ budget: plain({ assignments }), schedules: bills, paid: new Map(), today, maxPeriods: 1 });
    expect(result.steps).toEqual([
      expect.objectContaining({ amount: 3000, reason: { kind: 'payment', name: 'Water', date: '2026-12-11', cost: 5000, had: 2000 } }),
      expect.objectContaining({ amount: 1000, reason: { kind: 'payment', name: 'Netflix', date: '2026-12-20', cost: 1000, had: 0 } }),
    ]);

    const paidWater = new Map([['Water', ['2026-12-12']]]);
    expect(autoBudget({ budget: plain({ assignments }), schedules: bills, paid: paidWater, today, maxPeriods: 1 }).assigned).toBe(0);
  });

  it('has no pay days before a new job starts', () => {
    const job = schedule('New job', { amount: 300_000, anchorDate: '2027-02-28', isSalary: true, categoryId: INCOME_CATEGORY_ID });
    const { periods } = autoBudget({
      budget: plain({ targets: [target({ categoryId: 'fun', amount: 100 })] }),
      schedules: [job],
      paid: new Map(),
      today,
    });
    expect(periods.slice(0, 2)).toEqual([
      { start: today, end: '2027-02-27', month: '2027-01' },
      { start: '2027-02-28', end: '2027-03-27', month: '2027-03' },
    ]);
  });

  it('leaves a category whose monthly target is snoozed alone, bills or not', () => {
    const snoozed = plain({
      targets: [target({ categoryId: 'subs', amount: 6000 })],
      assignments: [{ month: '2026-11', categoryId: 'subs', amount: 6000 }],
      snoozes: [{ categoryId: 'subs', month: '2026-12' }],
    });
    const bill = schedule('Netflix', { amount: -1000, anchorDate: '2026-12-20', categoryId: 'subs' });
    const result = autoBudget({ budget: snoozed, schedules: [bill], paid: new Map(), today, maxPeriods: 1 });
    expect(steps(result)).toEqual([]);
  });
});
