import { describe, it, expect } from 'vitest';
import { INCOME_CATEGORY_ID, type BudgetInput, autoBudget, computeBudget } from '../index.ts';
import { target, budget, schedule } from '../test/auto-budget.ts';

describe('money taken out of a month still to come', () => {
  const salary = schedule('Salary', { amount: 300_000, anchorDate: '2027-01-22', isSalary: true, categoryId: INCOME_CATEGORY_ID });
  const rent = schedule('Rent', { amount: -10_000, anchorDate: '2026-12-29', categoryId: 'rent' });
  const income = { date: '2026-12-22', amount: 100_000, categoryId: INCOME_CATEGORY_ID };
  const run = (overrides: Partial<BudgetInput>) => {
    const input = {
      budget: budget({ transactions: [income], ...overrides }),
      schedules: [salary, rent],
      paid: new Map(),
      today: '2026-12-24',
    };
    const result = autoBudget(input);
    const after = { ...input.budget, assignments: [...input.budget.assignments, ...result.assignments] };
    const at = (month: string) => computeBudget({ input: after, month, current: '2026-12' });
    const again = autoBudget({ ...input, budget: after });
    return { result, at, again };
  };

  it('is shared out too, so nothing is left in Ready to Assign', () => {
    const { result, at, again } = run({
      targets: [target({ categoryId: 'phone', amount: 3000 }), target({ categoryId: 'groceries', amount: 30_000 })],
      assignments: [
        { month: '2027-01', categoryId: 'rent', amount: -10_000 },
        { month: '2027-01', categoryId: 'phone', amount: -3000 },
        { month: '2027-01', categoryId: 'groceries', amount: -20_000 },
      ],
    });
    expect(result).toMatchObject({ available: 133_000, assigned: 133_000, left: 0 });
    for (const month of ['2026-12', '2027-01', '2027-02', '2027-03']) {
      expect(at(month).readyToAssign).toBe(0);
    }
    expect(at('2027-01').groups[0]?.categories.filter((line) => line.available < 0)).toEqual([]);
    expect(again.assignments).toEqual([]);
  });

  it('brings a category nothing else funds back up to nothing', () => {
    const { result, at } = run({ assignments: [{ month: '2027-01', categoryId: 'fun', amount: -500 }] });
    expect(result.steps).toContainEqual({
      month: '2027-01',
      categoryId: 'fun',
      amount: 500,
      reason: { kind: 'overspend', overspent: 500, ahead: true },
    });
    expect(result.left).toBe(0);
    expect(at('2027-02').readyToAssign).toBe(0);
  });

  it('puts savings back before the bills of the month they were taken from use up the money', () => {
    const yearly = {
      ...target({ categoryId: 'car', amount: 410_000, month: '2026-12' }),
      kind: 'yearly' as const,
      dueDate: '2026-12-31',
      unit: 'year' as const,
    };
    const water = schedule('Water', { amount: -90_000, anchorDate: '2027-02-10', categoryId: 'subs' });
    const input = {
      budget: budget({
        targets: [yearly],
        assignments: [
          { month: '2026-12', categoryId: 'car', amount: 410_000 },
          { month: '2027-02', categoryId: 'car', amount: -34_167 },
        ],
        transactions: [
          { ...income, amount: 500_000 },
          { date: '2026-12-23', amount: -410_000, categoryId: 'car' },
        ],
      }),
      schedules: [{ ...salary, anchorDate: '2026-12-28' }, water],
      paid: new Map(),
      today: '2026-12-24',
    };
    const result = autoBudget(input);

    expect(result.steps).toMatchObject([
      { month: '2027-01', categoryId: 'car', amount: 34_167, reason: { kind: 'target' } },
      { month: '2027-02', categoryId: 'car', amount: 34_167, reason: { kind: 'target', goal: 0, had: -34_167 } },
      { month: '2027-02', categoryId: 'subs', amount: 90_000 - 34_167, reason: { kind: 'payment' } },
    ]);
    const after = { ...input.budget, assignments: [...input.budget.assignments, ...result.assignments] };
    const car = computeBudget({ input: after, month: '2027-02', current: '2026-12' }).groups[0]!.categories.find(({ id }) => id === 'car');

    expect(car).toMatchObject({ assigned: 0, available: 34_167, targetLikely: 34_167, targetFunded: 0 });
    expect(result.left).toBe(0);
  });

  it('gives a snoozed target back only what was taken out', () => {
    const { result } = run({
      targets: [target({ categoryId: 'phone', amount: 3000 })],
      snoozes: [{ categoryId: 'phone', month: '2027-01' }],
      assignments: [{ month: '2027-01', categoryId: 'phone', amount: -2000 }],
    });
    expect(result.steps.filter(({ month, categoryId }) => month === '2027-01' && categoryId === 'phone')).toMatchObject([
      { amount: 2000, reason: { kind: 'target', goal: 0, had: -2000, snoozed: true } },
    ]);
  });

  it('only tops up a category without a target as its payments need, while it still has something', () => {
    const gym = schedule('Gym', { frequency: 'once', amount: -3000, anchorDate: '2027-01-10', categoryId: 'fun' });
    const input = {
      budget: budget({
        targets: [],
        transactions: [income],
        assignments: [
          { month: '2026-12', categoryId: 'fun', amount: 3000 },
          { month: '2027-01', categoryId: 'fun', amount: -2000 },
        ],
      }),
      schedules: [salary, gym],
      paid: new Map(),
      today: '2026-12-24',
    };
    expect(autoBudget(input).steps).toMatchObject([
      { month: '2027-01', categoryId: 'fun', amount: 2000, reason: { kind: 'payment', cost: 3000, had: 1000 } },
    ]);
  });

  it("doesn't share out what this month's overspending will take", () => {
    const { result, at } = run({
      targets: [target({ categoryId: 'phone', amount: 3000 })],
      transactions: [
        { ...income, amount: 1000 },
        { date: '2026-12-23', amount: -6000, categoryId: 'groceries' },
      ],
      assignments: [{ month: '2027-01', categoryId: 'subs', amount: -9000 }],
    });

    expect(result.steps[0]).toMatchObject({ categoryId: 'groceries', amount: 1000 });
    expect(result.assignments.reduce((total, { month, amount }) => total + (month > '2026-12' ? amount : 0), 0)).toBe(4000);
    expect(at('2026-12').readyToAssign).toBe(0);
  });
});
