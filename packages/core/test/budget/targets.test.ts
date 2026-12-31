import { describe, expect, it } from 'bun:test';
import {
  computeAutoBudget,
  type BudgetInput,
  type CategoryTarget,
  computeBudget,
  computeForecast,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
  buildTargetMonth,
  type TargetRule,
} from '#src/index.ts';
import { input as buildInput } from '#test/support/budget.ts';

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
const nothing = { computeAssignedIn: () => 0, leftover: 0 };

const input = (targets: CategoryTarget[], income = 100_000): BudgetInput => ({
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
const weekly = ({ categoryId, amount, dueDate }: { categoryId: string; amount: number; dueDate: string }): CategoryTarget => ({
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
    const line = computeBudget({ input: input([weekly({ categoryId: 'food', amount: 4600, dueDate: '2026-12-05' })]), month: '2026-12' })
      .groups[0]!.categories[0]!;
    expect(line).toMatchObject({ target: 18_400, targetFunded: 0, targetRule: { kind: 'weekly', amount: 4600 } });
  });

  it('funds weekly targets a week at a time, in date order, then shares of longer ones', () => {
    const result = computeAutoBudget({
      budget: input(
        [
          weekly({ categoryId: 'food', amount: 4600, dueDate: '2026-12-05' }),
          weekly({ categoryId: 'fuel', amount: 2000, dueDate: '2026-12-03' }),
          { ...weekly({ categoryId: 'holiday', amount: 60_000, dueDate: '2027-05-31' }), month: '2026-12', kind: 'yearly', unit: 'year' },
        ],
        24_000,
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

      ['food', 2200, '2026-12-26'],
    ]);
  });

  it('gives a longer target its share once the weekly ones are funded', () => {
    const result = computeAutoBudget({
      budget: input([
        weekly({ categoryId: 'food', amount: 1000, dueDate: '2026-12-05' }),
        { ...weekly({ categoryId: 'holiday', amount: 60_000, dueDate: '2027-05-31' }), month: '2026-12', unit: 'year' },
      ]),
      schedules: [],
      paid: new Map(),
      today: '2026-12-01',
    });
    expect(result.assignments).toEqual([
      { month: '2026-12', categoryId: 'food', amount: 4000 },

      { month: '2026-12', categoryId: 'holiday', amount: 10_000 },
    ]);
  });

  it('counts what was assigned earlier towards a longer target, and leaves one that has its share', () => {
    const holiday = {
      ...weekly({ categoryId: 'holiday', amount: 60_000, dueDate: '2027-05-31' }),
      kind: 'yearly' as const,
      unit: 'year' as const,
    };
    const run = (assignments: BudgetInput['assignments']) =>
      computeAutoBudget({ budget: { ...input([holiday]), assignments }, schedules: [], paid: new Map(), today: '2026-12-01' }).assignments;

    expect(run([{ month: '2026-09', categoryId: 'holiday', amount: 30_000 }])).toEqual([
      { month: '2026-12', categoryId: 'holiday', amount: 5000 },
    ]);
    expect(run([{ month: '2026-12', categoryId: 'holiday', amount: 10_000 }])).toEqual([]);
  });
});

const line = (budget: BudgetInput, month: string) =>
  computeBudget({ input: budget, month }).groups[0]!.categories.find((found) => found.id === 'holiday')!;

const run = (budget: BudgetInput, schedules: RecurringTransaction[] = []) =>
  computeAutoBudget({ budget, schedules, paid: new Map(), today: '2026-12-01' });

const budget = (categoryId: string, target: CategoryTarget): BudgetInput => ({
  ...input([target]),
  assignments: [
    { month: '2026-11', categoryId, amount: 30_000 },
    { month: '2026-12', categoryId, amount: -30_000 },
  ],
  snoozes: [{ categoryId, month: '2026-12' }],
});

describe('snoozing a target', () => {
  const holiday: CategoryTarget = {
    ...weekly({ categoryId: 'holiday', amount: 60_000, dueDate: '2027-05-31' }),
    month: '2026-12',
    kind: 'yearly',
    unit: 'year',
  };

  it('asks a longer target for nothing that month, and more of the months after', () => {
    const budget: BudgetInput = {
      ...input([holiday]),
      assignments: [{ month: '2026-12', categoryId: 'holiday', amount: 10_000 }],
      snoozes: [{ categoryId: 'holiday', month: '2027-01' }],
    };
    expect(line(budget, '2027-01')).toMatchObject({
      target: 0,
      targetSnoozed: true,
      targetProgress: { saved: 10_000, total: 60_000, steps: 5, step: 1, due: 10_000 },
    });

    expect(line(budget, '2027-02')).toMatchObject({
      target: 12_500,
      targetSnoozed: false,
      targetProgress: { due: 22_500 },
    });

    expect(line({ ...budget, targets: [{ ...holiday, mode: 'refill' }] }, '2027-02').target).toBe(12_500);
  });

  it('spreads a longer target around a month snoozed ahead of time', () => {
    const budget = { ...input([holiday]), snoozes: [{ categoryId: 'holiday', month: '2027-02' }] };
    expect(line(budget, '2026-12')).toMatchObject({
      target: 12_000,
      targetProgress: { steps: 5, step: 1, due: 12_000 },
    });

    expect(line({ ...budget, snoozes: [{ categoryId: 'food', month: '2027-02' }] }, '2026-12').target).toBe(10_000);

    const once = rule({ repeat: false, dueDate: '2026-12-20' });
    expect(
      buildTargetMonth({
        rule: once,
        setIn: '2026-12',
        month: '2026-12',
        funding: { ...nothing, isSnoozedIn: () => true, computeGivenUpIn: () => 0 },
      }),
    ).toEqual({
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
    const targets = [
      weekly({ categoryId: 'food', amount: 1000, dueDate: '2026-12-05' }),
      weekly({ categoryId: 'fuel', amount: 2000, dueDate: '2026-12-03' }),
      holiday,
    ];
    const snoozes = ['food', 'fuel', 'holiday'].map((categoryId) => ({ categoryId, month: '2026-12' }));
    expect(run({ ...input(targets), snoozes }, [bill]).steps).toEqual<unknown>([
      expect.objectContaining({
        categoryId: 'fuel',
        amount: 5500,
        reason: expect.objectContaining({ kind: 'payment', name: 'MOT' }) as unknown,
      }),
    ]);

    const assignments = [{ month: '2026-12', categoryId: 'food', amount: 3000 }];
    expect(run({ ...input(targets), snoozes, assignments }).steps).toEqual([]);
  });

  it('gives a snoozed target back what re-budgeting took out of it, and no more', () => {
    for (const mode of ['add', 'refill'] as const) {
      expect(run(budget('holiday', { ...holiday, month: '2026-11', mode })).assignments).toEqual([
        { month: '2026-12', categoryId: 'holiday', amount: 30_000 },
      ]);
      const [step] = run(budget('food', { ...weekly({ categoryId: 'food', amount: 1000, dueDate: '2026-12-05' }), mode })).steps;
      expect(step).toMatchObject({ amount: 30_000, reason: { kind: 'target', goal: 0, had: -30_000, snoozed: true } });
    }
  });

  const events = (snoozes: NonNullable<BudgetInput['snoozes']> = []) =>
    computeForecast({
      today: '2026-12-20',
      months: 0,
      opening: 100_000,
      recurring: [],
      matches: [],
      budget: {
        ...input([weekly({ categoryId: 'food', amount: 1000, dueDate: '2026-12-05' }), { ...holiday, dueDate: '2026-12-28' }]),
        snoozes,
      },
    }).events.map((event) => [event.name, event.date]);

  it('leaves a snoozed target out of the forecast, whether it’s spent or saved up for', () => {
    expect(events([])).toEqual([
      ['food', '2026-12-26'],
      ['holiday', '2026-12-28'],
    ]);
    expect(events(['food', 'holiday'].map((categoryId) => ({ categoryId, month: '2026-12' })))).toEqual([]);
  });
});

const dining = (amount: number) =>
  computeBudget({
    input: buildInput({
      targets: [
        { categoryId: 'games', month: '2026-12', amount: 1000, kind: 'weekly', dueDate: '2026-12-07', unit: 'week', mode: 'refill' },
      ],
      assignments: [{ month: '2026-12', categoryId: 'games', amount: 3000 }],
      transactions: [{ date: '2026-12-10', amount, categoryId: 'games' }],
    }),
    month: '2027-01',
    current: '2026-12',
  })
    .groups.flatMap((group) => group.categories)
    .find(({ id }) => id === 'games')?.leftoverNotCounted;

describe('a weekly target topped up for next month', () => {
  it('counts what’s left after a refund, but not after spending', () => {
    expect([dining(500), dining(-500)]).toEqual([0, 2500]);
  });
});
