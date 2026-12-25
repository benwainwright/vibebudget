import { describe, it, expect } from 'vitest';
import { autoBudget, computeBudget, periodMonth } from '../index.ts';
import { target, budget, schedule, schedules, paid } from '../test/auto-budget.ts';

describe('autoBudget, a pay period at a time', () => {
  it('funds payments day by day, then targets, one pay period at a time until the money runs out', () => {
    const result = autoBudget({ budget: budget(), schedules, paid, today: '2026-12-15' });
    expect(result.periods).toEqual([
      { start: '2026-12-15', end: '2026-12-27', month: '2026-12' },
      { start: '2026-12-28', end: '2027-01-27', month: '2027-01' },
      { start: '2027-01-28', end: '2027-02-27', month: '2027-02' },
      { start: '2027-02-28', end: '2027-03-27', month: '2027-03' },
    ]);
    expect(
      result.steps.map((step) => [step.month, step.categoryId, step.amount, step.reason.kind === 'payment' ? step.reason.name : 'target']),
    ).toEqual([
      ['2026-12', 'rent', 100_000, 'Rent'],
      ['2026-12', 'phone', 3000, 'target'],
      ['2026-12', 'groceries', 10_000, 'target'],

      ['2027-01', 'phone', 2000, 'Phone'],
      ['2027-01', 'car', 15_000, 'Car tax'],
      ['2027-01', 'subs', 1000, 'Netflix'],
      ['2027-01', 'rent', 100_000, 'Rent'],
      ['2027-01', 'phone', 1000, 'target'],
      ['2027-01', 'groceries', 30_000, 'target'],
      ['2027-02', 'phone', 2000, 'Phone'],
      ['2027-02', 'subs', 1000, 'Netflix'],
      ['2027-02', 'rent', 100_000, 'Rent'],
      ['2027-02', 'phone', 1000, 'target'],
      ['2027-02', 'groceries', 30_000, 'target'],
      ['2027-03', 'phone', 2000, 'Phone'],
      ['2027-03', 'subs', 1000, 'Netflix'],

      ['2027-03', 'rent', 81_000, 'Rent'],
    ]);
    expect(result.assigned).toBe(480_000);
    expect(result.left).toBe(0);
    expect(result.assignments).toContainEqual({ month: '2027-01', categoryId: 'rent', amount: 100_000 });

    expect(result.steps[0]?.reason).toEqual({ kind: 'payment', name: 'Rent', date: '2026-12-20', cost: 100_000, had: 0 });
    expect(result.steps[2]?.reason).toEqual({
      kind: 'target',
      date: '2026-12-31',
      rule: expect.objectContaining({ kind: 'monthly', amount: 30_000 }) as unknown,
      goal: 30_000,
      had: 20_000,
    });
    expect(result.available).toBe(480_000);
  });

  it('counts money already assigned to later months', () => {
    const later = budget({ assignments: [{ month: '2027-01', categoryId: 'rent', amount: 60_000 }] });
    const result = autoBudget({
      budget: later,
      schedules: schedules.slice(0, 2),
      paid,
      today: '2026-12-15',
      maxPeriods: 2,
    });
    expect(result.assignments).toEqual([
      { month: '2026-12', categoryId: 'groceries', amount: 30_000 },
      { month: '2026-12', categoryId: 'rent', amount: 100_000 },
      { month: '2026-12', categoryId: 'phone', amount: 3000 },
      { month: '2027-01', categoryId: 'rent', amount: 40_000 },

      { month: '2027-01', categoryId: 'phone', amount: 3000 },
      { month: '2027-01', categoryId: 'groceries', amount: 30_000 },
    ]);
    expect(result.left).toBe(500_000 - 60_000 - 10_000 - 196_000);

    expect(computeBudget({ input: later, month: '2026-12' }).readyToAssign).toBe(500_000 - 60_000);
    expect(computeBudget({ input: later, month: '2027-01' }).readyToAssign).toBe(500_000 - 60_000 - 10_000);
    const after = { ...later, assignments: [...later.assignments, ...result.assignments] };
    expect(computeBudget({ input: after, month: '2026-12' }).readyToAssign).toBe(result.left);
  });

  it('counts money left over from last month towards the target', () => {
    const result = autoBudget({
      budget: budget({ assignments: [{ month: '2026-11', categoryId: 'groceries', amount: 25_000 }] }),
      schedules: [],
      paid: new Map(),
      today: '2026-12-15',
    });
    expect(result.assignments).toEqual([
      { month: '2026-12', categoryId: 'phone', amount: 3000 },
      { month: '2026-12', categoryId: 'groceries', amount: 5000 },
    ]);
  });

  it('follows targets that change from month to month', () => {
    const targets = [
      target({ categoryId: 'phone', amount: 3000 }),
      target({ categoryId: 'groceries', amount: 30_000 }),
      target({ categoryId: 'groceries', amount: 10_000, month: '2027-01' }),
      target({ categoryId: 'groceries', amount: null, month: '2027-02' }),
    ];
    const result = autoBudget({ budget: budget({ targets }), schedules: schedules.slice(0, 1), paid, today: '2026-12-15', maxPeriods: 3 });
    expect(result.assignments.filter((entry) => entry.categoryId === 'groceries')).toEqual([
      { month: '2026-12', categoryId: 'groceries', amount: 10_000 },

      { month: '2027-01', categoryId: 'groceries', amount: 10_000 },
    ]);
    expect(result.assignments.filter((entry) => entry.categoryId === 'phone').map((entry) => entry.amount)).toEqual([3000, 3000, 3000]);

    const month = (name: string) =>
      computeBudget({ input: budget({ targets }), month: name }).groups[0]?.categories.find((line) => line.id === 'groceries');
    expect(month('2026-12')).toMatchObject({ target: 30_000, targetSetHere: false });
    expect(month('2027-01')).toMatchObject({ target: 10_000, targetSetHere: true });
    expect(month('2027-03')).toMatchObject({ target: null, targetSetHere: false });

    expect(month('2026-12')?.targetBefore).toBeNull();
    expect(month('2027-01')?.targetBefore).toMatchObject({ kind: 'monthly', amount: 30_000 });
    expect(month('2027-02')?.targetBefore).toMatchObject({ amount: 10_000 });
    expect(month('2027-03')?.targetBefore).toBeNull();
    expect(computeBudget({ input: budget({ targets: [] }), month: '2026-12' }).groups[0]?.categories[0]).toMatchObject({
      target: null,
      targetSetHere: false,
    });
  });

  it('leaves out payments from before a schedule starts', () => {
    const later = [
      schedule('Insurance', { amount: -4000, anchorDate: '2027-02-20', categoryId: 'car' }),
      schedule('Class', { amount: -3000, anchorDate: '2026-11-22', query: 'date >= 2027-02-01', categoryId: 'fun' }),
    ];
    const { steps } = autoBudget({
      budget: budget({ targets: [] }),
      schedules: [schedules[0]!, ...later],
      paid: new Map(),
      today: '2026-12-15',
      maxPeriods: 4,
    });
    expect(steps.flatMap(({ reason }) => (reason.kind === 'payment' ? [[reason.name, reason.date]] : []))).toEqual([
      ['Insurance', '2027-02-20'],
      ['Class', '2027-02-22'],
      ['Insurance', '2027-03-20'],
      ['Class', '2027-03-22'],
    ]);
  });

  it('funds a payment due the day before pay day out of the money there is now', () => {
    const eve = schedule('Eve', { frequency: 'once', amount: -7000, anchorDate: '2026-12-27', categoryId: 'fun' });
    const result = autoBudget({
      budget: budget({ targets: [target({ categoryId: 'groceries', amount: 20_000 })] }),
      schedules: [schedules[0]!, eve],
      paid: new Map(),
      today: '2026-12-15',
      maxPeriods: 1,
    });
    expect(result.assignments).toEqual([{ month: '2026-12', categoryId: 'fun', amount: 7000 }]);
  });

  it('without a salary, fills one period to the end of the month', () => {
    const result = autoBudget({ budget: budget(), schedules: [], paid: new Map(), today: '2026-12-15' });
    expect(result.periods).toEqual([{ start: '2026-12-15', end: '2026-12-31', month: '2026-12' }]);
    expect(result.assigned).toBe(13_000);
    expect(result.left).toBe(480_000 - 13_000);
  });

  it('does nothing without money to assign', () => {
    const overspent = budget({ assignments: [{ month: '2026-12', categoryId: 'fun', amount: 900_000 }] });
    const result = autoBudget({ budget: overspent, schedules, paid, today: '2026-12-15' });
    expect(result).toEqual({ assignments: [], steps: [], periods: [], freed: 0, available: 0, assigned: 0, left: -400_000 });
  });

  it('leaves a payment the category already has the money for', () => {
    const shop = schedule('Shop', { amount: -5000, anchorDate: '2026-12-20', frequency: 'once', categoryId: 'groceries' });
    const result = autoBudget({ budget: budget(), schedules: [shop], paid: new Map(), today: '2026-12-15' });

    expect(result.steps.map((step) => step.reason.kind)).toEqual(['target', 'target']);
  });

  it('names the month a period spends most of its days in', () => {
    expect(periodMonth('2026-12-15', '2027-01-14')).toBe('2026-12');
    expect(periodMonth('2026-12-28', '2027-01-27')).toBe('2027-01');
    expect(periodMonth('2027-01-30', '2027-02-02')).toBe('2027-02');
  });
});
