import { describe, it, expect } from 'vitest';
import { INCOME_CATEGORY_ID, type RecurringTransaction } from '../index.ts';
import { run, schedule } from '../test/auto-budget.ts';
import { takenBack, december, bill, january } from '../test/taking-back.ts';

describe('autoBudget, taking money back', () => {
  const income = { date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID };

  const free = ({
    amount,
    bills,
    paid = {},
    more = [],
  }: {
    amount: number;
    bills: RecurringTransaction[];
    paid?: Record<string, string[]>;
    more?: object[];
  }) => {
    const assignments = [december('subs', amount), ...(more as ReturnType<typeof december>[])];
    const paidDates = new Map(Object.entries(paid));
    return takenBack(run({ assignments, transactions: [income] }, { schedules: bills, paid: paidDates }));
  };

  describe('from a category with scheduled payments but no target', () => {
    it('takes back what was set aside for a payment that has been cancelled', () => {
      const bills = [
        bill({ id: 'Disney', anchorDate: '2026-12-27', more: { amount: -1599 } }),
        bill({ id: 'Now TV', anchorDate: '2026-12-07', more: { query: 'date <= 2026-12-14' } }),
      ];
      const paid = { 'Now TV': ['2026-12-07'] };
      expect(free({ amount: 2598, bills, paid, more: january(1599) })).toEqual([['subs', -999]]);
      expect(free({ amount: 1599, bills, paid, more: january(1599) })).toEqual([]);

      expect(free({ amount: 2598, bills, paid })).toEqual([]);
      expect(free({ amount: 2598, bills, paid, more: january(1000) })).toEqual([['subs', -400]]);
      expect(free({ amount: 2598, bills, paid, more: january(-100) })).toEqual([]);

      expect(free({ amount: 999, bills: bills.slice(1), paid })).toEqual([['subs', -999]]);
    });

    it('says what the payments need, and changes nothing the next time', () => {
      const overrides = { assignments: [december('subs', 3000)], transactions: [income] };
      const schedules = [bill({ id: 'Disney', anchorDate: '2026-12-27', more: { frequency: 'once' } })];
      const result = run(overrides, { schedules });
      expect(result.steps[0]).toEqual({
        month: '2026-12',
        categoryId: 'subs',
        amount: -2000,
        reason: { kind: 'overfunded', rule: null, goal: 1000, had: 3000 },
      });
      expect(run({ ...overrides, assignments: [...overrides.assignments, ...result.assignments] }, { schedules }).steps).toEqual([]);
    });

    it('keeps enough for late payments, and the next of ones that come round less than monthly', () => {
      expect(free({ amount: 5000, bills: [bill({ id: 'Late', anchorDate: '2026-12-03' })] })).toEqual([['subs', -3000]]);
      expect(free({ amount: 5000, bills: [bill({ id: 'Paid', anchorDate: '2026-12-03' })], paid: { Paid: ['2026-12-03'] } })).toEqual([
        ['subs', -4000],
      ]);
      const long = [
        bill({ id: 'Yearly', anchorDate: '2027-06-01', more: { frequency: 'yearly', amount: -3000 } }),
        bill({ id: 'Once', anchorDate: '2027-03-01', more: { frequency: 'once', amount: -500 } }),
        bill({ id: 'Every 3 years', anchorDate: '2029-01-01', more: { frequency: 'every 3 years', amount: -100 } }),
      ];
      expect(free({ amount: 5000, bills: long })).toEqual([['subs', -1400]]);
      expect(free({ amount: 2000, bills: long })).toEqual([]);
    });

    it('leaves it alone when a payment’s amount isn’t known', () => {
      expect(
        free({
          amount: 5000,
          bills: [bill({ id: 'Vague', anchorDate: '2026-12-20', more: { amount: null } }), bill({ id: 'Known', anchorDate: '2026-12-21' })],
        }),
      ).toEqual([]);
    });

    it('takes it all back when none of them go out of it any more', () => {
      expect(free({ amount: 5000, bills: [bill({ id: 'Refund', anchorDate: '2026-12-20', more: { amount: 1000 } })] })).toEqual([
        ['subs', -5000],
      ]);
      expect(free({ amount: 5000, bills: [bill({ id: 'Old', anchorDate: '2026-09-20', more: { frequency: 'once' } })] })).toEqual([
        ['subs', -5000],
      ]);
      expect(free({ amount: 5000, bills: [bill({ id: 'Elsewhere', anchorDate: '2026-12-20', more: { categoryId: null } })] })).toEqual([
        ['subs', -5000],
      ]);

      const splits = [
        { categoryId: INCOME_CATEGORY_ID, amount: 295_000 },
        { categoryId: 'subs', amount: 5000 },
      ];
      const wage = schedule('Wage', {
        amount: 300_000,
        anchorDate: '2026-12-20',
        categoryId: INCOME_CATEGORY_ID,
        changes: [{ due: '2026-12-20', date: '2026-12-20', amount: 300_000, splits }],
      });
      expect(free({ amount: 5000, bills: [wage] })).toEqual([['subs', -5000]]);
    });
  });
});
