import { describe, expect, it } from 'bun:test';
import { listTargetSuggestions, type BudgetInput, type RecurringTransaction } from '#src/index.ts';
import { simpleBudget, simpleSchedule } from '#test/support/fixtures.ts';

const TODAY = '2027-01-02';
const MONTHS = ['2026-10', '2026-11', '2026-12'];

const spend = (...amounts: number[]) =>
  amounts.map((amount, index) => ({ date: `${String(MONTHS.at(index))}-05`, amount: -amount, categoryId: 'fun' }));

const STARTED = [{ month: '2026-09', categoryId: 'bills', amount: 1 }];

interface Setup extends Partial<BudgetInput> {
  target?: Partial<BudgetInput['targets'][number]>;
  schedules?: RecurringTransaction[];
}

const suggest = ({ target = {}, schedules = [], ...budget }: Setup) =>
  listTargetSuggestions({
    budget: simpleBudget({
      assignments: STARTED,
      targets: [{ categoryId: 'fun', month: '2026-09', amount: 10_000, ...target }],
      ...budget,
    }),
    schedules,
    today: TODAY,
  });

const LOW = spend(12_100, 13_000, 40_000);
const HIGH = spend(4000, 6100, 5000);

describe('listTargetSuggestions', () => {
  it('raises a target that most months went over to what a typical month took, to the next £5', () => {
    expect(suggest({ transactions: LOW })).toEqual([
      {
        categoryId: 'fun',
        name: 'fun',
        kind: 'low',
        rule: { kind: 'monthly', mode: 'refill', amount: 10_000, dueDate: null, repeat: true, every: 1, unit: 'month' },
        suggested: 13_000,
        spent: [
          { month: '2026-10', amount: 12_100 },
          { month: '2026-11', amount: 13_000 },
          { month: '2026-12', amount: 40_000 },
        ],
      },
    ]);
    expect(suggest({ transactions: spend(12_100, 12_100, 0) })).toMatchObject([{ suggested: 12_500 }]);
  });

  it('leaves a target that one month went over, or that months barely went over', () => {
    expect(suggest({ transactions: spend(9500, 9500, 40_000) })).toEqual([]);
    expect(suggest({ transactions: spend(10_900, 10_900, 10_900) })).toEqual([]);
    expect(suggest({ transactions: spend(11_000, 11_000, 11_000) })).toEqual([]);
  });

  it('lowers a refill target that no month came near to what the dearest took', () => {
    expect(suggest({ transactions: HIGH })).toMatchObject([{ kind: 'high', suggested: 6500 }]);
    expect(suggest({ transactions: spend(4000, 9500, 4000) })).toEqual([]);
  });

  it('leaves a high target that saves up, or that nothing was spent from', () => {
    expect(suggest({ transactions: HIGH, target: { mode: 'add' } })).toEqual([]);
    expect(suggest({ transactions: LOW, target: { mode: 'add' } })).toHaveLength(1);
    expect(suggest({ transactions: [] })).toEqual([]);
  });

  it('leaves one too small to change by £5', () => {
    expect(suggest({ transactions: spend(300, 200, 100), target: { amount: 500 } })).toEqual([]);
  });

  it('suggests a weekly target by the week', () => {
    const weekly = { kind: 'weekly', unit: 'week', amount: 2000 } as const;
    expect(suggest({ transactions: spend(13_000, 13_000, 13_000), target: weekly })).toMatchObject([{ suggested: 3000 }]);
    expect(suggest({ transactions: spend(8600, 8600, 8600), target: weekly })).toEqual([]);
  });

  it('counts what was paid in cash', () => {
    expect(suggest({ transactions: spend(9000, 9000, 9000), cash: spend(4000, 4000, 4000) })).toMatchObject([{ suggested: 13_000 }]);
  });

  it('leaves targets of any other kind, and categories without one', () => {
    const yearly = { kind: 'yearly', unit: 'year', dueDate: '2027-06-01' } as const;
    expect(suggest({ transactions: LOW, target: yearly })).toEqual([]);
    expect(suggest({ transactions: LOW, target: { every: 2 } })).toEqual([]);
    expect(suggest({ transactions: LOW, target: { repeat: false, dueDate: '2027-01-31' } })).toEqual([]);
    expect(suggest({ transactions: LOW, target: { amount: null } })).toEqual([]);
    expect(suggest({ transactions: LOW, targets: [] })).toEqual([]);
  });

  it('leaves a category with scheduled payments going out', () => {
    const bill = simpleSchedule('Club', { categoryId: 'fun', amount: -500 });
    expect(suggest({ transactions: LOW, schedules: [bill] })).toEqual([]);
    expect(suggest({ transactions: LOW, schedules: [{ ...bill, amount: null }] })).toEqual([]);
    expect(suggest({ transactions: LOW, schedules: [{ ...bill, amount: 500 }] })).toHaveLength(1);
    expect(suggest({ transactions: LOW, schedules: [{ ...bill, categoryId: 'bills' }] })).toHaveLength(1);
  });

  it('leaves a target already changed for this month or later', () => {
    const before = { categoryId: 'fun', month: '2026-09', amount: 10_000 };
    expect(suggest({ transactions: LOW, targets: [before, { ...before, month: '2027-01' }] })).toEqual([]);
    expect(suggest({ transactions: LOW, targets: [before, { ...before, month: '2027-03' }] })).toEqual([]);
  });

  it('leaves a target snoozed in any of those months, and a hidden category', () => {
    expect(suggest({ transactions: LOW, snoozes: [{ categoryId: 'fun', month: '2026-11' }] })).toEqual([]);
    expect(suggest({ transactions: LOW, snoozes: [{ categoryId: 'fun', month: '2026-08' }] })).toHaveLength(1);
    const categories = simpleBudget().categories.map((category) => ({ ...category, hidden: true }));
    expect(suggest({ transactions: LOW, categories })).toEqual([]);
  });

  it('waits until there are three whole months to go by', () => {
    expect(suggest({ transactions: LOW, assignments: [{ month: '2026-11', categoryId: 'bills', amount: 1 }] })).toEqual([]);
    expect(suggest({ transactions: LOW, assignments: [{ month: '2026-10', categoryId: 'bills', amount: 1 }] })).toHaveLength(1);
  });
});
