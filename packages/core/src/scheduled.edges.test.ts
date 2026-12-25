import { describe, expect, it } from 'vitest';
import { computeBudget, withScheduled, type BudgetInput, type RecurringTransaction } from './index.ts';
import { budget, schedule, today } from './testing/fixtures.ts';

describe('a month with its scheduled payments', () => {
  const month = (
    recurring: RecurringTransaction[],
    fields: Partial<BudgetInput> = {},
    shown = '2026-12',
    matches: { recurringId: string; date: string }[] = [],
  ) => {
    const input = computeBudget(budget(fields), shown);
    const pay = { from: '2026-12-01', to: '2027-01-20', fromPay: true };
    return withScheduled(input, recurring, matches, today, pay).groups[0]?.categories[0];
  };
  const bill = (id: string, anchorDate: string, fields: Partial<RecurringTransaction> = {}) =>
    schedule(id, { categoryId: 'bills', amount: -10000, anchorDate, frequency: 'once', ...fields });

  it('stops at the last day of the month, for the list and what’s short', () => {
    const line = month([bill('Last', '2026-12-31'), bill('First', '2027-01-01'), bill('Other', '2026-12-20', { categoryId: null })]);
    expect(line?.scheduled.map(({ name }) => name)).toEqual(['Last']);
    expect(line?.billsShort).toBe(10000);
  });

  it('is late only once its days of grace are over, and never short in a month that’s gone', () => {
    const status = (date: string) => month([bill('A', date)])?.scheduled[0]?.status;
    expect(status('2026-12-09')).toBe('due');
    expect(status('2026-12-08')).toBe('late');
    expect(month([bill('Old', '2026-11-20')], {}, '2026-11')).toMatchObject({ billsShort: 0, scheduled: [{ status: 'late' }] });
  });

  it('counts only a schedule’s own payments as settling what’s owed before a later month', () => {
    const matches = [{ recurringId: 'Someone else’s', date: '2026-12-20' }];
    expect(month([bill('A', '2026-12-20')], {}, '2027-01', matches)?.owedBefore).toBe(10000);
    expect(month([bill('A', '2026-12-20')], {}, '2027-01', [{ recurringId: 'A', date: '2026-12-20' }])?.owedBefore).toBe(0);
    // Due on the month's own first day, it isn't owed before it, and money in never is.
    expect(month([bill('A', '2027-01-01'), bill('In', '2026-12-20', { amount: 500 })], {}, '2027-01')?.owedBefore).toBe(0);
  });

  it('puts what was left over, not what this month added or spent, on earlier payments', () => {
    const fields = {
      assignments: [
        { month: '2026-12', categoryId: 'bills', amount: 7000 },
        { month: '2027-01', categoryId: 'bills', amount: 4000 },
      ],
      transactions: [{ date: '2027-01-02', amount: -1000, categoryId: 'bills' }],
    };
    expect(month([bill('A', '2026-12-20')], fields, '2027-01')).toMatchObject({ owedBefore: 10000, leftoverNotCounted: 7000 });
  });
});
