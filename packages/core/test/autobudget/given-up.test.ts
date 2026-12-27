import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  type BudgetInput,
  type CategoryTarget,
  forecast,
  INCOME_CATEGORY_ID,
} from '#src/index.ts';
import { income, simpleBudget, simpleSchedule } from '#test/support/fixtures.ts';

const today = '2026-12-10';
const monthly: CategoryTarget = {
  categoryId: 'fun',
  month: '2026-12',
  amount: 10_000,
  mode: 'refill',
};
const weekly: CategoryTarget = {
  ...monthly,
  amount: 2500,
  mode: 'add',
  kind: 'weekly',
  unit: 'week',
  dueDate: '2026-12-06',
};

const budgetWith = (fields: Parameters<typeof simpleBudget>[0] = {}): BudgetInput =>
  simpleBudget({
    targets: [monthly],
    assignments: [{ month: '2026-12', categoryId: 'fun', amount: 7000 }],
    givenUp: [{ month: '2026-12', categoryId: 'fun', amount: 3000 }],
    transactions: [income(100_000)],
    ...fields,
  });

const run = (budget: BudgetInput, schedules: Parameters<typeof autoBudget>[0]['schedules'] = []) =>
  autoBudget({ budget, schedules, paid: new Map(), today, maxPeriods: 1 });

const inDecember = (result: ReturnType<typeof autoBudget>) =>
  result.steps
    .filter(({ month }) => month === '2026-12')
    .map(({ categoryId, amount, reason }) => ({ categoryId, amount, reason }));

const inJanuary = (givenUp: number) => {
  const budget = budgetWith({
    targets: [{ ...monthly, month: '2027-01' }],
    assignments: [{ month: '2027-01', categoryId: 'fun', amount: -2000 }],
    givenUp: [{ month: '2027-01', categoryId: 'fun', amount: givenUp }],
  });
  const schedules = [
    simpleSchedule('Pay', {
      isSalary: true,
      amount: 100,
      anchorDate: '2027-01-20',
      categoryId: INCOME_CATEGORY_ID,
    }),
  ];
  const { steps } = run(budget, schedules);
  return steps
    .filter(({ month }) => month === '2027-01')
    .map(({ amount, reason }) => [amount, 'goal' in reason ? reason.goal : null]);
};

const gapsWith = (budget: BudgetInput) =>
  forecast({ today, months: 0, opening: 100_000, recurring: [], matches: [], budget })
    .events.filter((event) => event.date.startsWith('2026-12') && event.kind === 'target')
    .map(({ target, funded, short, alreadySpent }) => ({ target, funded, short, alreadySpent }));

describe('auto budget, after money was moved out of a target', () => {
  it('gives new money to what’s still unfunded instead', () => {
    const targets = [monthly, { ...monthly, categoryId: 'bills', amount: 95_000 }];
    const { assignments } = run(budgetWith({ targets, ids: ['fun', 'bills'] }));
    expect(assignments).toEqual([{ month: '2026-12', categoryId: 'bills', amount: 93_000 }]);
    expect(run(budgetWith({ targets, ids: ['fun', 'bills'], givenUp: [] })).assignments).toEqual([
      { month: '2026-12', categoryId: 'fun', amount: 3000 },
      { month: '2026-12', categoryId: 'bills', amount: 90_000 },
    ]);
  });

  it('still tops it up for a scheduled payment, and doesn’t take that back', () => {
    const bill = simpleSchedule('Show', {
      categoryId: 'fun',
      amount: -9000,
      anchorDate: '2026-12-20',
      frequency: 'once',
    });
    const first = run(budgetWith(), [bill]);
    expect(inDecember(first)).toMatchObject([
      { categoryId: 'fun', amount: 2000, reason: { kind: 'payment', cost: 9000, had: 7000 } },
    ]);
    const after = budgetWith({
      assignments: [{ month: '2026-12', categoryId: 'fun', amount: 9000 }],
    });
    expect(inDecember(run(after, [bill]))).toEqual([]);
  });

  it('tops up only the part that wasn’t given up', () => {
    const budget = budgetWith({
      assignments: [{ month: '2026-12', categoryId: 'fun', amount: 2000 }],
    });
    expect(inDecember(run(budget))).toMatchObject([
      { amount: 5000, reason: { kind: 'target', goal: 7000, had: 2000, givenUp: 3000 } },
    ]);
  });

  it('leaves it off the last of a weekly target’s dates', () => {
    const budget = budgetWith({ targets: [weekly], assignments: [] });
    const steps = inDecember(run(budget));
    expect(steps.map(({ amount }) => amount)).toEqual([2500, 2500, 2000]);
  });

  it('gives a longer target the rest of its share', () => {
    const yearly: CategoryTarget = {
      ...monthly,
      amount: 60_000,
      kind: 'yearly',
      unit: 'year',
      dueDate: '2027-05-31',
    };
    const unfunded = run(budgetWith({ targets: [yearly], assignments: [] }));
    expect(inDecember(unfunded)).toMatchObject([
      { amount: 7000, reason: { goal: 7000, had: 0, givenUp: 3000 } },
    ]);
    const funded = run(budgetWith({ targets: [yearly] }));
    expect(inDecember(funded)).toEqual([]);
  });

  it('puts back only what wasn’t given up of a month below nothing', () => {
    expect(inJanuary(0)[0]).toEqual([2000, 0]);
    expect(inJanuary(500)[0]).toEqual([1500, 0]);
    expect(inJanuary(2000).every(([, goal]) => goal !== 0)).toBe(true);
    expect(inJanuary(12_000)).toEqual([]);
  });
});

describe('the forecast, after money was moved out of a target', () => {
  it('counts it as funded', () => {
    expect(gapsWith(budgetWith())).toEqual([
      { target: -7000, funded: 7000, short: 0, alreadySpent: 0 },
    ]);
  });

  it('still says what was spent early', () => {
    const transactions = [
      income(100_000),
      { date: '2026-12-05', amount: -6000, categoryId: 'fun' },
    ];
    expect(gapsWith(budgetWith({ transactions }))).toEqual([
      { target: -7000, funded: 1000, short: 0, alreadySpent: 6000 },
    ]);
  });

  it('takes it off only once when the target is due several times', () => {
    const budget = budgetWith({
      targets: [{ ...weekly, amount: 5000 }],
      assignments: [],
      givenUp: [{ month: '2026-12', categoryId: 'fun', amount: 7000 }],
    });
    expect(gapsWith(budget).map(({ target, short }) => ({ target, short }))).toEqual([
      { target: -5000, short: 0 },
      { target: -5000, short: 0 },
      { target: -3000, short: 0 },
    ]);
  });
});
