import { describe, it, expect } from 'vitest';
import { type BudgetInput, INCOME_CATEGORY_ID, computeBudget, autoBudget } from '../index.ts';
import { target, budget, schedule, schedules } from '../test/auto-budget.ts';

const rent = schedule('Rent', { amount: -10_000, anchorDate: '2027-01-10', categoryId: 'rent' });

const bill = ({ id, amount, query = '' }: { id: string; amount: number; query?: string }) =>
  schedule(id, { amount, anchorDate: '2026-12-27', query, categoryId: 'rent' });

const gives = (input: BudgetInput, bills = [rent]) =>
  autoBudget({ budget: input, schedules: [schedules[0]!, ...bills], paid: new Map(), today: '2026-12-15', maxPeriods: 3 })
    .assignments.filter((entry) => entry.categoryId === 'rent')
    .map((entry) => [entry.month, entry.amount]);

describe('autoBudget, with money left over', () => {
  describe('money left over from this month, for the next', () => {
    const dec = '2026-12';
    const jan = '2027-01';
    const feb = '2027-02';
    const setup = (overrides: Partial<BudgetInput>) =>
      budget({ targets: [], assignments: [{ month: dec, categoryId: 'rent', amount: 10_000 }], ...overrides });
    const income = { date: '2026-12-01', amount: 500_000, categoryId: INCOME_CATEGORY_ID };
    const spent = { date: '2026-12-05', amount: -1000, categoryId: 'rent' };
    const refill = [target({ categoryId: 'rent', amount: 10_000 })];
    const weekly = [
      { ...target({ categoryId: 'rent', amount: 2500 }), kind: 'weekly' as const, dueDate: '2026-12-07', unit: 'week' as const },
    ];
    const add = [{ ...target({ categoryId: 'rent', amount: 10_000 }), mode: 'add' as const }];
    const line = (input: BudgetInput, month: string) =>
      computeBudget({ input, month, current: dec }).groups[0]!.categories.find((found) => found.id === 'rent')!;

    it('doesn’t count for a monthly refill, even with nothing spent from it', () => {
      const input = setup({ targets: refill, transactions: [income] });
      expect(line(input, dec)).toMatchObject({ available: 10_000, targetFunded: 10_000, leftoverNotCounted: 0 });
      for (const month of [jan, feb]) {
        expect(line(input, month)).toMatchObject({ target: 10_000, targetFunded: 0, leftoverNotCounted: 10_000 });
      }
      for (const bills of [[], [rent]]) {
        expect(gives(input, bills)).toEqual([
          [jan, 10_000],
          [feb, 10_000],
        ]);
      }
    });

    it('counts for a monthly refill once the month comes, and auto budget takes back what’s too much', () => {
      const assignments = [dec, jan].map((month) => ({ month, categoryId: 'rent', amount: 10_000 }));
      const input = setup({ targets: refill, transactions: [income], assignments });
      expect(line(input, jan)).toMatchObject({ available: 20_000, targetFunded: 10_000, leftoverNotCounted: 10_000 });
      expect(computeBudget({ input, month: jan }).groups[0]!.categories.find((found) => found.id === 'rent')).toMatchObject({
        available: 20_000,
        targetFunded: 20_000,
        leftoverNotCounted: 0,
      });
      const { steps, freed } = autoBudget({ budget: input, schedules: [], paid: new Map(), today: '2027-01-01' });
      expect(freed).toBe(10_000);
      expect(steps[0]).toMatchObject({
        month: jan,
        categoryId: 'rent',
        amount: -10_000,
        reason: { kind: 'overfunded', goal: 10_000, had: 20_000 },
      });
    });

    it('counts for a weekly refill nothing has been spent from, for that one month', () => {
      const input = setup({ targets: weekly, transactions: [income] });
      expect(line(input, jan)).toMatchObject({ target: 10_000, targetFunded: 10_000, leftoverNotCounted: 0 });
      expect(line(input, feb)).toMatchObject({ target: 10_000, targetFunded: 0, leftoverNotCounted: 10_000 });
      expect(gives(input, [])).toEqual([[feb, 10_000]]);
    });

    it('doesn’t count for a weekly refill that’s been spent from, even with enough left', () => {
      const input = setup({
        targets: weekly,
        transactions: [income, spent],
        assignments: [{ month: '2026-11', categoryId: 'rent', amount: 11_000 }],
      });
      expect(line(input, dec)).toMatchObject({ available: 10_000, targetFunded: 11_000, leftoverNotCounted: 0 });
      expect(line(input, jan)).toMatchObject({ available: 10_000, targetFunded: 0, leftoverNotCounted: 10_000 });
      expect(gives(input, [])).toContainEqual([jan, 10_000]);
    });

    it('doesn’t count towards bills in a category whose target sets more aside', () => {
      const input = setup({ targets: add, transactions: [income] });
      expect(line(input, jan)).toMatchObject({ available: 10_000, targetFunded: 0, leftoverNotCounted: 10_000 });
      expect(gives(input)).toEqual([
        [jan, 10_000],
        [feb, 10_000],
      ]);
    });

    it('without a target, tops the category up to what its bills need, counting what this month’s don’t', () => {
      const holding = (amount: number, more: Partial<BudgetInput> = {}) =>
        setup({ assignments: [{ month: dec, categoryId: 'rent', amount }], transactions: [income], ...more });
      expect(line(holding(10_000), jan)).toMatchObject({ available: 10_000, leftoverNotCounted: 0 });

      expect(gives(holding(10_000))).toEqual([[feb, 10_000]]);
      expect(gives(holding(4000))).toEqual([
        [jan, 6000],
        [feb, 10_000],
      ]);

      const tv = [bill({ id: 'Disney', amount: -1599 }), bill({ id: 'Now TV', amount: -999, query: 'date <= 2026-12-14' })];
      const months = [
        [jan, 600],
        [feb, 1599],
      ];
      expect(gives(holding(2598), tv)).toEqual(months);

      const assignments = [[dec, 2598] as const, ...(months as [string, number][])].map(([month, amount]) => ({
        month,
        categoryId: 'rent',
        amount,
      }));
      expect(gives(holding(0, { assignments }), tv)).toEqual([]);

      expect(gives(holding(50_000), tv)).toEqual([
        [dec, -46_802],
        [feb, 1599],
      ]);
    });

    it('keeps what a late bill needs out of what counts for the next month', () => {
      const late = schedule('Late', { frequency: 'once', amount: -4000, anchorDate: '2026-12-05', categoryId: 'rent' });
      const january = schedule('January', { frequency: 'once', amount: -10_000, anchorDate: '2027-01-10', categoryId: 'rent' });
      const input = setup({ transactions: [income] });
      expect(gives(input, [late, january])).toEqual([[jan, 4000]]);
      const paid = new Map([['Late', ['2026-12-05']]]);
      const { assignments } = autoBudget({ budget: input, schedules: [schedules[0]!, late, january], paid, today: '2026-12-15' });
      expect(assignments).toEqual([]);
    });

    it('counts what was there before a longer target starts', () => {
      const targets = [
        {
          ...target({ categoryId: 'rent', amount: 20_000, month: jan }),
          kind: 'yearly' as const,
          dueDate: '2027-01-10',
          unit: 'year' as const,
        },
      ];
      const input = setup({ targets, transactions: [income] });
      expect(line(input, jan)).toMatchObject({ target: 10_000, targetFunded: 0, leftoverNotCounted: 0 });
      expect(gives(input, [])).toContainEqual([jan, 10_000]);
    });

    it('counts for a longer target, which is saved up on purpose', () => {
      const targets = [
        {
          ...target({ categoryId: 'rent', amount: 20_000, month: dec }),
          mode: 'add' as const,
          kind: 'yearly' as const,
          dueDate: '2027-01-10',
          unit: 'year' as const,
        },
      ];
      const input = setup({ targets, transactions: [income] });
      expect(line(input, jan)).toMatchObject({ target: 10_000, targetFunded: 0, leftoverNotCounted: 0 });

      expect(
        gives(input, [schedule('Rent', { frequency: 'yearly', amount: -20_000, anchorDate: '2027-01-10', categoryId: 'rent' })]),
      ).toContainEqual([jan, 10_000]);
    });
  });
});
