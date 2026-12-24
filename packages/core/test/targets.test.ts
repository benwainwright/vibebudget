import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  computeBudget,
  forecast,
  INCOME_CATEGORY_ID,
  isShortTarget,
  nextYearlyDate,
  ruleOf,
  shareDate,
  targetDates,
  targetMonth,
  type BudgetInput,
  type CategoryTarget,
  type RecurringTransaction,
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
  it('steps days, weeks, months and years from the due date', () => {
    expect(targetDates(rule({}), '2026-12-01', '2026-12-31')).toEqual(['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']);
    expect(targetDates(rule({ unit: 'day', every: 10 }), '2026-11-20', '2026-12-20')).toEqual(['2026-12-05', '2026-12-15']);
    // The 31st is the last day of shorter months.
    expect(targetDates(rule({ unit: 'month', dueDate: '2026-01-31' }), '2026-02-01', '2026-04-30')).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    // A custom one says when it's first due. Any date the others fall on will do, so theirs go back before it.
    const yearly = rule({ unit: 'year', dueDate: '2027-01-01' });
    expect(targetDates(yearly, '2025-06-01', '2028-06-01')).toEqual(['2027-01-01', '2028-01-01']);
    expect(targetDates({ ...yearly, kind: 'yearly' }, '2025-06-01', '2028-06-01')).toEqual(['2026-01-01', '2027-01-01', '2028-01-01']);
    expect(targetDates(rule({ repeat: false }), '2026-12-01', '2026-12-31')).toEqual(['2026-12-05']);
    expect(targetDates(rule({ repeat: false }), '2027-01-01', '2027-01-31')).toEqual([]);
    // Both ends count.
    for (const [from, to] of [
      ['2026-12-05', '2026-12-08'],
      ['2026-12-01', '2026-12-05'],
    ] as const) {
      expect(targetDates(rule({}), from, to)).toEqual(['2026-12-05']);
      expect(targetDates(rule({ repeat: false }), from, to)).toEqual(['2026-12-05']);
      expect(targetDates(rule({ unit: 'month' }), from, to)).toEqual(['2026-12-05']);
    }
    // Targets from before kinds were monthly, due on the last day.
    expect(targetDates(ruleOf({ amount: 100 }), '2026-02-01', '2026-02-28')).toEqual(['2026-02-28']);
  });

  it('knows which targets come round at least monthly', () => {
    expect(isShortTarget(rule({}))).toBe(true);
    expect(isShortTarget(rule({ unit: 'week', every: 4 }))).toBe(true);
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
      progress: { saved: 5000, total: 18400, steps: 4, step: 4, due: 18400 },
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
      progress: { saved: 0, total: 12000, steps: 2, step: 1, due: 6000 },
    });
    expect(targetMonth(yearly, '2026-12', '2027-01', { assignedIn: (month) => (month === '2026-12' ? 6000 : 0), leftover: 0 })).toEqual({
      need: 6000,
      funded: 0,
      dates: ['2027-01-01'],
      progress: { saved: 6000, total: 12000, steps: 2, step: 2, due: 12000 },
    });
    // Set long ago: the next year runs from February to January, so it's a twelfth a month.
    expect(targetMonth(yearly, '2020-01', '2027-02', nothing).need).toBe(1000);
    expect(targetMonth(yearly, '2020-01', '2027-02', nothing).progress).toMatchObject({ steps: 12, step: 1 });
    // Ten months of £5 leave £70 for December and January; to refill, what's there counts.
    expect(targetMonth(yearly, '2020-01', '2027-12', { assignedIn: () => 500, leftover: 0 }).need).toBe(3500);
    const refill = targetMonth({ ...yearly, mode: 'refill' }, '2020-01', '2027-12', { assignedIn: () => 0, leftover: 10000 });
    expect(refill.need).toBe(1000);
    expect(refill.progress).toEqual({ saved: 10000, total: 12000, steps: 12, step: 11, due: 11000 });
  });

  it('counts only what was assigned since it was last due, every few months as well as yearly', () => {
    // Due 15 December, then 15 March: what November had went on December's.
    const quarterly = rule({ unit: 'month', every: 3, dueDate: '2026-12-15', amount: 9000 });
    const funding = { assignedIn: (month: string) => ({ '2026-11': 9000, '2027-01': 2000 })[month] ?? 0, leftover: 0 };
    expect(targetMonth(quarterly, '2020-01', '2027-01', funding).need).toBe(3000);
    expect(targetMonth(quarterly, '2020-01', '2027-02', funding)).toMatchObject({
      need: 3500,
      progress: { saved: 2000, steps: 3, step: 2 },
    });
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
      progress: { saved: 0, total: 9000, steps: 1, step: 1, due: 9000 },
    });
    const once = rule({ repeat: false, dueDate: '2027-02-10', amount: 9000 });
    expect(targetMonth(once, '2026-12', '2026-12', nothing).need).toBe(3000);
    expect(targetMonth(once, '2026-12', '2026-12', nothing).progress).toEqual({ saved: 0, total: 9000, steps: 3, step: 1, due: 3000 });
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

describe('snoozing a target', () => {
  const holiday: CategoryTarget = { ...weekly('holiday', 60000, '2027-05-31'), month: '2026-12', kind: 'yearly', unit: 'year' };
  const line = (budget: BudgetInput, month: string, id: string) =>
    computeBudget(budget, month).groups[0]!.categories.find((found) => found.id === id)!;
  const run = (budget: BudgetInput, schedules: RecurringTransaction[] = []) =>
    autoBudget({ budget, schedules, paid: new Map(), today: '2026-12-01' });

  it('asks a longer target for nothing that month, and more of the months after', () => {
    // £600 from December to May, with January snoozed after December had its £100.
    const budget: BudgetInput = {
      ...input([holiday]),
      assignments: [{ month: '2026-12', categoryId: 'holiday', amount: 10000 }],
      snoozes: [{ categoryId: 'holiday', month: '2027-01' }],
    };
    expect(line(budget, '2027-01', 'holiday')).toMatchObject({
      target: 0,
      targetSnoozed: true,
      targetProgress: { saved: 10000, total: 60000, steps: 5, step: 1, due: 10000 },
    });
    // £500 left over four months, not five; having found it isn't behind.
    expect(line(budget, '2027-02', 'holiday')).toMatchObject({ target: 12500, targetSnoozed: false, targetProgress: { due: 22500 } });
    // Refilling, it goes by what's there.
    expect(line({ ...budget, targets: [{ ...holiday, mode: 'refill' }] }, '2027-02', 'holiday').target).toBe(12500);
  });

  it('spreads a longer target around a month snoozed ahead of time', () => {
    const budget = { ...input([holiday]), snoozes: [{ categoryId: 'holiday', month: '2027-02' }] };
    expect(line(budget, '2026-12', 'holiday')).toMatchObject({ target: 12000, targetProgress: { steps: 5, step: 1, due: 12000 } });
    // Another category's snooze changes nothing.
    expect(line({ ...budget, snoozes: [{ categoryId: 'food', month: '2027-02' }] }, '2026-12', 'holiday').target).toBe(10000);
    // Snoozed throughout, it never asks.
    const once = rule({ repeat: false, dueDate: '2026-12-20' });
    expect(targetMonth(once, '2026-12', '2026-12', { ...nothing, snoozedIn: () => true })).toEqual({
      need: 0,
      funded: 0,
      dates: ['2026-12-20'],
      progress: { saved: 0, total: 4600, steps: 1, step: 0, due: 0 },
    });
  });

  it('gives a snoozed target nothing in auto budget, but still funds its scheduled payments', () => {
    const bill: RecurringTransaction = {
      id: 'mot',
      name: 'MOT',
      nextDate: null,
      frequency: 'once',
      categoryId: 'fuel',
      query: '',
      sortOrder: 1,
      amount: -5500,
      anchorDate: '2026-12-15',
      isSalary: false,
    };
    const targets = [weekly('food', 1000, '2026-12-05'), weekly('fuel', 2000, '2026-12-03'), holiday];
    const snoozes = ['food', 'fuel', 'holiday'].map((categoryId) => ({ categoryId, month: '2026-12' }));
    expect(run({ ...input(targets), snoozes }, [bill]).steps).toEqual([
      expect.objectContaining({ categoryId: 'fuel', amount: 5500, reason: expect.objectContaining({ kind: 'payment', name: 'MOT' }) }),
    ]);
    // What was assigned before snoozing stays where it is.
    const assignments = [{ month: '2026-12', categoryId: 'food', amount: 3000 }];
    expect(run({ ...input(targets), snoozes, assignments }).steps).toEqual([]);
  });

  it('gives a snoozed target back what re-budgeting took out of it, and no more', () => {
    // £300 saved by November, then all put back in Ready to Assign in December.
    const budget = (categoryId: string, target: CategoryTarget): BudgetInput => ({
      ...input([target]),
      assignments: [
        { month: '2026-11', categoryId, amount: 30000 },
        { month: '2026-12', categoryId, amount: -30000 },
      ],
      snoozes: [{ categoryId, month: '2026-12' }],
    });
    for (const mode of ['add', 'refill'] as const) {
      expect(run(budget('holiday', { ...holiday, month: '2026-11', mode })).assignments).toEqual([
        { month: '2026-12', categoryId: 'holiday', amount: 30000 },
      ]);
      const [step] = run(budget('food', { ...weekly('food', 1000, '2026-12-05'), mode })).steps;
      expect(step).toMatchObject({ amount: 30000, reason: { kind: 'target', goal: 0, had: -30000, snoozed: true } });
    }
  });

  it('leaves a snoozed target out of the forecast, whether it’s spent or saved up for', () => {
    const events = (snoozes: BudgetInput['snoozes']) =>
      forecast({
        today: '2026-12-20',
        months: 0,
        opening: 100000,
        recurring: [],
        matches: [],
        budget: { ...input([weekly('food', 1000, '2026-12-05'), { ...holiday, dueDate: '2026-12-28' }]), snoozes },
        targets: 'full',
      }).events.map((event) => [event.name, event.date]);
    expect(events([])).toEqual([
      ['food', '2026-12-26'],
      ['holiday', '2026-12-28'],
    ]);
    expect(events(['food', 'holiday'].map((categoryId) => ({ categoryId, month: '2026-12' })))).toEqual([]);
  });
});

describe('shareDate', () => {
  const long = (fields: Partial<TargetRule>) => rule({ kind: 'custom', unit: 'month', every: 3, ...fields });

  it('is the day of the month the target is due, or the last day of a shorter month', () => {
    expect(shareDate(long({ dueDate: '2027-03-31' }), '2027-02')).toBe('2027-02-28');
    expect(shareDate(long({ dueDate: '2027-03-31' }), '2027-05')).toBe('2027-05-31');
    expect(shareDate(long({ dueDate: '2027-09-26', repeat: false }), '2026-12')).toBe('2026-12-26');
    // Every so many weeks, it's the day it's next due.
    expect(shareDate(long({ dueDate: '2027-01-10', unit: 'week', every: 6 }), '2027-01')).toBe('2027-01-10');
    expect(shareDate(long({ dueDate: '2027-01-10', unit: 'week', every: 6 }), '2027-02')).toBe('2027-02-21');
  });

  it('is nothing once a target that doesn’t repeat is past', () => {
    expect(shareDate(long({ dueDate: '2026-11-26', repeat: false }), '2026-12')).toBeNull();
  });
});

describe('nextYearlyDate', () => {
  const yearly = (dueDate: string) => ({ ...rule({ kind: 'yearly', unit: 'year' }), dueDate });

  it('keeps the due date until its month is over, then moves on a year at a time', () => {
    expect(nextYearlyDate(yearly('2027-04-01'), '2027-03')).toBe('2027-04-01');
    expect(nextYearlyDate(yearly('2027-04-01'), '2027-04')).toBe('2027-04-01');
    expect(nextYearlyDate(yearly('2027-04-01'), '2027-05')).toBe('2028-04-01');
    expect(nextYearlyDate(yearly('2027-04-01'), '2029-05')).toBe('2030-04-01');
    // One that starts more than a year from now isn't brought forward.
    expect(nextYearlyDate(yearly('2029-04-01'), '2027-03')).toBe('2029-04-01');
  });

  it('uses the end of February in years without a 29th', () => {
    expect(nextYearlyDate(yearly('2028-02-29'), '2028-03')).toBe('2029-02-28');
  });
});

describe('a custom target before it is first due', () => {
  const nothing = { assignedIn: () => 0, leftover: 0 };

  it('saves for its first date, not one a repeat earlier', () => {
    const insurance = rule({ unit: 'year', dueDate: '2028-03-01', amount: 16000 });
    // December 2026 to March 2028 is 16 months.
    const { need, progress } = targetMonth(insurance, '2026-12', '2026-12', nothing);
    expect(need).toBe(1000);
    expect(progress).toMatchObject({ step: 1, steps: 16, due: 1000 });
    // Once it's been due, it runs from one date to the next.
    expect(targetMonth(insurance, '2026-12', '2028-04', nothing).progress).toMatchObject({ step: 1, steps: 12 });
  });

  it('asks for nothing before a frequent one starts', () => {
    const weekly = rule({ dueDate: '2027-01-16' });
    expect(targetMonth(weekly, '2026-12', '2026-12', nothing)).toMatchObject({ need: 0, dates: [] });
    expect(targetMonth(weekly, '2026-12', '2027-01', nothing).dates).toEqual(['2027-01-16', '2027-01-23', '2027-01-30']);
  });
});
