import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  computeBudget,
  forecast,
  INCOME_CATEGORY_ID,
  targetMonth,
  type BudgetInput,
  type CategoryTarget,
  type RecurringTransaction,
  type TargetRule,
} from '../index.ts';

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
      expect.objectContaining({
        categoryId: 'fuel',
        amount: 5500,
        reason: expect.objectContaining({ kind: 'payment', name: 'MOT' }) as unknown,
      }),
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
      }).events.map((event) => [event.name, event.date]);
    expect(events([])).toEqual([
      ['food', '2026-12-26'],
      ['holiday', '2026-12-28'],
    ]);
    expect(events(['food', 'holiday'].map((categoryId) => ({ categoryId, month: '2026-12' })))).toEqual([]);
  });
});
