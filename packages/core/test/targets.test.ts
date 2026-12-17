import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  computeBudget,
  INCOME_CATEGORY_ID,
  isShortTarget,
  ruleOf,
  targetDates,
  targetMonth,
  type BudgetInput,
  type CategoryTarget,
  type TargetRule,
} from '../src/index.ts';

const rule = (overrides: Partial<TargetRule>): TargetRule => ({
  kind: 'custom',
  mode: 'add',
  amount: 4600,
  dueDate: '2026-12-05',
  repeat: true,
  every: 1,
  unit: 'week',
  ...overrides,
});
const nothing = { assignedIn: () => 0, leftover: 0 };

describe('targetDates', () => {
  it('steps days, weeks, months and years from the due date, either way', () => {
    expect(targetDates(rule({}), '2026-12-01', '2026-12-31')).toEqual(['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']);
    expect(targetDates(rule({ unit: 'day', every: 10 }), '2026-11-20', '2026-12-10')).toEqual(['2026-11-25', '2026-12-05']);
    // The 31st is the last day of shorter months.
    expect(targetDates(rule({ unit: 'month', dueDate: '2026-01-31' }), '2026-02-01', '2026-04-30')).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    expect(targetDates(rule({ unit: 'year', dueDate: '2027-01-01' }), '2025-06-01', '2028-06-01')).toEqual([
      '2026-01-01',
      '2027-01-01',
      '2028-01-01',
    ]);
    expect(targetDates(rule({ repeat: false }), '2026-12-01', '2026-12-31')).toEqual(['2026-12-05']);
    expect(targetDates(rule({ repeat: false }), '2027-01-01', '2027-01-31')).toEqual([]);
    // Targets from before kinds were monthly, due on the last day.
    expect(targetDates(ruleOf({ amount: 100 }), '2026-02-01', '2026-02-28')).toEqual(['2026-02-28']);
  });

  it('knows which targets come round at least monthly', () => {
    expect(isShortTarget(rule({}))).toBe(true);
    expect(isShortTarget(rule({ unit: 'week', every: 5 }))).toBe(false);
    expect(isShortTarget(rule({ unit: 'day', every: 31 }))).toBe(true);
    expect(isShortTarget(rule({ unit: 'day', every: 32 }))).toBe(false);
    expect(isShortTarget(rule({ unit: 'month' }))).toBe(true);
    expect(isShortTarget(rule({ unit: 'month', every: 2 }))).toBe(false);
    expect(isShortTarget(rule({ unit: 'year' }))).toBe(false);
    expect(isShortTarget(rule({ repeat: false }))).toBe(false);
  });
});

describe('targetMonth', () => {
  it('asks for a weekly target each week, counting leftovers only to refill', () => {
    const funding = { assignedIn: () => 5000, leftover: 3000 };
    expect(targetMonth(rule({}), '2026-01', '2026-12', funding)).toEqual({
      need: 18400,
      funded: 5000,
      dates: ['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26'],
      // A week at a time, all of them by the end of the month.
      progress: { saved: 5000, total: 18400, steps: 4, step: 4 },
    });
    expect(targetMonth(rule({ mode: 'refill' }), '2026-01', '2026-12', funding).funded).toBe(8000);
  });

  it('spreads a yearly target over the months up to when it’s due, from when it was set', () => {
    const yearly = rule({ unit: 'year', dueDate: '2027-01-01', amount: 12000 });
    // Set in December: December and January share it.
    expect(targetMonth(yearly, '2026-12', '2026-12', nothing)).toEqual({
      need: 6000,
      funded: 0,
      dates: [],
      // Of the whole £120, half should be found by the end of December.
      progress: { saved: 0, total: 12000, steps: 2, step: 1 },
    });
    expect(targetMonth(yearly, '2026-12', '2027-01', { assignedIn: (month) => (month === '2026-12' ? 6000 : 0), leftover: 0 })).toEqual({
      need: 6000,
      funded: 0,
      dates: ['2027-01-01'],
      progress: { saved: 6000, total: 12000, steps: 2, step: 2 },
    });
    // Set long ago: the next year runs from February to January, so it's a twelfth a month.
    expect(targetMonth(yearly, '2020-01', '2027-02', nothing).need).toBe(1000);
    expect(targetMonth(yearly, '2020-01', '2027-02', nothing).progress).toMatchObject({ steps: 12, step: 1 });
    // Ten months of £5 leave £70 for December and January; to refill, what's there counts.
    expect(targetMonth(yearly, '2020-01', '2027-12', { assignedIn: () => 500, leftover: 0 }).need).toBe(3500);
    const refill = targetMonth({ ...yearly, mode: 'refill' }, '2020-01', '2027-12', { assignedIn: () => 0, leftover: 10000 });
    expect(refill.need).toBe(1000);
    expect(refill.progress).toEqual({ saved: 10000, total: 12000, steps: 12, step: 11 });
  });

  it('spreads every few months, and stops once a one-off is past', () => {
    expect(targetMonth(rule({ unit: 'month', every: 3, dueDate: '2026-12-15', amount: 9000 }), '2020-01', '2027-01', nothing).need).toBe(
      3000,
    );
    expect(targetMonth(rule({ unit: 'week', every: 6, dueDate: '2026-12-15', amount: 9000 }), '2020-01', '2027-01', nothing).need).toBe(
      9000,
    );
    // Every 40 days from 15 December: next due 24 January, last due in December, so January has it all.
    expect(targetMonth(rule({ unit: 'day', every: 40, dueDate: '2026-12-15', amount: 9000 }), '2020-01', '2027-01', nothing)).toEqual({
      need: 9000,
      funded: 0,
      dates: ['2027-01-24'],
      progress: { saved: 0, total: 9000, steps: 1, step: 1 },
    });
    const once = rule({ repeat: false, dueDate: '2027-02-10', amount: 9000 });
    expect(targetMonth(once, '2026-12', '2026-12', nothing).need).toBe(3000);
    expect(targetMonth(once, '2026-12', '2026-12', nothing).progress).toEqual({ saved: 0, total: 9000, steps: 3, step: 1 });
    expect(targetMonth(once, '2026-12', '2027-03', nothing)).toEqual({ need: 0, funded: 0, dates: [], progress: null });
  });
});

const input = (targets: CategoryTarget[], income = 100000): BudgetInput => ({
  groups: [{ id: 'g', name: 'Everything', sortOrder: 1, potId: null }],
  categories: ['food', 'fuel', 'holiday'].map((id, index) => ({
    id,
    groupId: 'g',
    name: id,
    sortOrder: index,
    hidden: false,
    potId: null,
  })),
  assignments: [],
  targets,
  transactions: [{ date: '2026-12-01', amount: income, categoryId: INCOME_CATEGORY_ID }],
});
const weekly = (categoryId: string, amount: number, dueDate: string): CategoryTarget => ({
  categoryId,
  month: '2026-01',
  kind: 'weekly',
  mode: 'add',
  amount,
  dueDate,
  repeat: true,
  every: 1,
  unit: 'week',
});

describe('targets on the budget and in auto budget', () => {
  it('shows what the month asks for and has', () => {
    const line = computeBudget(input([weekly('food', 4600, '2026-12-05')]), '2026-12').groups[0]!.categories[0]!;
    expect(line).toMatchObject({ target: 18400, targetFunded: 0, targetRule: { kind: 'weekly', amount: 4600 } });
  });

  it('funds weekly targets a week at a time, in date order, then shares of longer ones', () => {
    const result = autoBudget({
      budget: input(
        [
          weekly('food', 4600, '2026-12-05'),
          weekly('fuel', 2000, '2026-12-03'),
          { ...weekly('holiday', 60000, '2027-05-31'), month: '2026-12', kind: 'yearly', unit: 'year' },
        ],
        24000,
      ),
      schedules: [],
      paid: new Map(),
      today: '2026-12-01',
    });
    expect(result.steps.map((step) => [step.categoryId, step.amount, step.reason.kind === 'target' && step.reason.date])).toEqual([
      ['fuel', 2000, '2026-12-03'],
      ['food', 4600, '2026-12-05'],
      ['fuel', 2000, '2026-12-10'],
      ['food', 4600, '2026-12-12'],
      ['fuel', 2000, '2026-12-17'],
      ['food', 4600, '2026-12-19'],
      ['fuel', 2000, '2026-12-24'],
      // The money runs out before the last week's food and the holiday's share.
      ['food', 2200, '2026-12-26'],
    ]);
  });

  it('gives a longer target its share once the weekly ones are funded', () => {
    const result = autoBudget({
      budget: input([weekly('food', 1000, '2026-12-05'), { ...weekly('holiday', 60000, '2027-05-31'), month: '2026-12', unit: 'year' }]),
      schedules: [],
      paid: new Map(),
      today: '2026-12-01',
    });
    expect(result.assignments).toEqual([
      { month: '2026-12', categoryId: 'food', amount: 4000 },
      // December to May: a sixth.
      { month: '2026-12', categoryId: 'holiday', amount: 10000 },
    ]);
  });

  it('counts what was assigned earlier towards a longer target, and leaves one that has its share', () => {
    const holiday = { ...weekly('holiday', 60000, '2027-05-31'), kind: 'yearly' as const, unit: 'year' as const };
    const run = (assignments: BudgetInput['assignments']) =>
      autoBudget({ budget: { ...input([holiday]), assignments }, schedules: [], paid: new Map(), today: '2026-12-01' }).assignments;
    // From June: £300 by November leaves £300 over December to May.
    expect(run([{ month: '2026-09', categoryId: 'holiday', amount: 30000 }])).toEqual([
      { month: '2026-12', categoryId: 'holiday', amount: 5000 },
    ]);
    expect(run([{ month: '2026-12', categoryId: 'holiday', amount: 10000 }])).toEqual([]);
  });
});
