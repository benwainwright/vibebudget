import { describe, expect, it } from 'vitest';
import {
  INCOME_CATEGORY_ID,
  autoBudget,
  computeBudget,
  periodMonth,
  type BudgetInput,
  type Category,
  type RecurringTransaction,
} from '../src/index.ts';

const category = (id: string, sortOrder: number, hidden = false): Category => ({
  id,
  groupId: 'g1',
  name: id,
  sortOrder,
  hidden,
  potId: null,
});
const target = (categoryId: string, amount: number | null, month = '2026-01') => ({ categoryId, month, amount });

const budget = (overrides: Partial<BudgetInput> = {}): BudgetInput => ({
  groups: [{ id: 'g1', name: 'Everything', sortOrder: 1, potId: null }],
  categories: [
    category('rent', 1),
    category('subs', 2),
    category('phone', 3),
    category('car', 4),
    category('groceries', 5),
    category('old', 6, true),
    category('fun', 7),
  ],
  targets: [target('phone', 3000), target('groceries', 30000), target('old', 5000)],
  assignments: [{ month: '2026-12', categoryId: 'groceries', amount: 20000 }],
  transactions: [
    { date: '2026-12-01', amount: 500000, categoryId: INCOME_CATEGORY_ID },
    { date: '2026-12-05', amount: -10000, categoryId: 'groceries' },
  ],
  ...overrides,
});

const schedule = (id: string, overrides: Partial<RecurringTransaction>): RecurringTransaction => ({
  id,
  name: id,
  nextDate: null,
  frequency: 'monthly',
  categoryId: null,
  query: '',
  sortOrder: 1,
  amount: null,
  anchorDate: null,
  isSalary: false,
  ...overrides,
});

const schedules = [
  schedule('Salary', { amount: 300000, anchorDate: '2026-12-28', isSalary: true, categoryId: INCOME_CATEGORY_ID }),
  schedule('Rent', { amount: -100000, anchorDate: '2026-12-20', categoryId: 'rent' }),
  schedule('Netflix', { amount: -1000, anchorDate: '2026-12-16', categoryId: 'subs' }),
  schedule('Phone', { amount: -2000, anchorDate: '2027-01-05', categoryId: 'phone' }),
  schedule('Car tax', { frequency: 'once', amount: -15000, anchorDate: '2027-01-10', categoryId: 'car' }),
  // None of these can be funded: income, no category, no amount, or a category that's gone.
  schedule('Refund', { amount: 500, anchorDate: '2026-12-20', categoryId: 'fun' }),
  schedule('Unknown', { amount: -500, anchorDate: '2026-12-20' }),
  schedule('Unpriced', { anchorDate: '2026-12-20', categoryId: 'fun' }),
  schedule('Gone', { amount: -500, anchorDate: '2026-12-20', categoryId: 'deleted' }),
];
// Netflix went out a day early this month.
const paid = new Map([['Netflix', ['2026-12-15']]]);

describe('autoBudget', () => {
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
      ['2026-12', 'rent', 100000, 'Rent'],
      ['2026-12', 'phone', 3000, 'target'],
      ['2026-12', 'groceries', 10000, 'target'],
      // December's targets are taken to be spent in December, so January starts again: the
      // phone bill, then the rest of the phone's £30 refill, and groceries' £300.
      ['2027-01', 'phone', 2000, 'Phone'],
      ['2027-01', 'car', 15000, 'Car tax'],
      ['2027-01', 'subs', 1000, 'Netflix'],
      ['2027-01', 'rent', 100000, 'Rent'],
      ['2027-01', 'phone', 1000, 'target'],
      ['2027-01', 'groceries', 30000, 'target'],
      ['2027-02', 'phone', 2000, 'Phone'],
      ['2027-02', 'subs', 1000, 'Netflix'],
      ['2027-02', 'rent', 100000, 'Rent'],
      ['2027-02', 'phone', 1000, 'target'],
      ['2027-02', 'groceries', 30000, 'target'],
      ['2027-03', 'phone', 2000, 'Phone'],
      ['2027-03', 'subs', 1000, 'Netflix'],
      // The money runs out part of the way through March's rent.
      ['2027-03', 'rent', 81000, 'Rent'],
    ]);
    expect(result.assigned).toBe(480000);
    expect(result.left).toBe(0);
    expect(result.assignments).toContainEqual({ month: '2027-01', categoryId: 'rent', amount: 100000 });
    // Each step says why: rent had nothing towards its £1,000; groceries had £200 of its £300 target.
    expect(result.steps[0]?.reason).toEqual({ kind: 'payment', name: 'Rent', date: '2026-12-20', cost: 100000, had: 0 });
    expect(result.steps[2]?.reason).toEqual({
      kind: 'target',
      date: '2026-12-31',
      rule: expect.objectContaining({ kind: 'monthly', amount: 30000 }),
      goal: 30000,
      had: 20000,
    });
    expect(result.available).toBe(480000);
  });

  it('counts money already assigned to later months', () => {
    const later = budget({ assignments: [{ month: '2027-01', categoryId: 'rent', amount: 60000 }] });
    const result = autoBudget({
      budget: later,
      schedules: schedules.slice(0, 2),
      paid,
      today: '2026-12-15',
      maxPeriods: 2,
    });
    expect(result.assignments).toEqual([
      // Groceries' £100 overspend is covered first, and counts towards its target.
      { month: '2026-12', categoryId: 'groceries', amount: 30000 },
      { month: '2026-12', categoryId: 'rent', amount: 100000 },
      { month: '2026-12', categoryId: 'phone', amount: 3000 },
      { month: '2027-01', categoryId: 'rent', amount: 40000 },
      { month: '2027-01', categoryId: 'phone', amount: 3000 },
      // December's £300 refill is taken to be spent in December, £100 of it already, so January needs another £300.
      { month: '2027-01', categoryId: 'groceries', amount: 30000 },
    ]);
    expect(result.left).toBe(500000 - 60000 - 10000 - 196000);
    // Ready to Assign held back December's £100 grocery overspend for January. Covering it frees that,
    // so it isn't counted twice and what's left is right.
    expect(computeBudget(later, '2026-12').readyToAssign).toBe(500000 - 60000 - 10000);
    const after = { ...later, assignments: [...later.assignments, ...result.assignments] };
    expect(computeBudget(after, '2026-12').readyToAssign).toBe(result.left);
  });

  it('counts money left over from last month towards the target', () => {
    const result = autoBudget({
      budget: budget({ assignments: [{ month: '2026-11', categoryId: 'groceries', amount: 25000 }] }),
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
      target('phone', 3000),
      target('groceries', 30000),
      target('groceries', 10000, '2027-01'),
      target('groceries', null, '2027-02'),
    ];
    const result = autoBudget({ budget: budget({ targets }), schedules: schedules.slice(0, 1), paid, today: '2026-12-15', maxPeriods: 3 });
    expect(result.assignments.filter((entry) => entry.categoryId === 'groceries')).toEqual([
      { month: '2026-12', categoryId: 'groceries', amount: 10000 },
      // January's lower target; from February there's none.
      { month: '2027-01', categoryId: 'groceries', amount: 10000 },
    ]);
    expect(result.assignments.filter((entry) => entry.categoryId === 'phone').map((entry) => entry.amount)).toEqual([3000, 3000, 3000]);

    const month = (m: string) => computeBudget(budget({ targets }), m).groups[0]?.categories.find((line) => line.id === 'groceries');
    expect(month('2026-12')).toMatchObject({ target: 30000, targetSetHere: false });
    expect(month('2027-01')).toMatchObject({ target: 10000, targetSetHere: true });
    expect(month('2027-03')).toMatchObject({ target: null, targetSetHere: false });
    expect(computeBudget(budget({ targets: [] }), '2026-12').groups[0]?.categories[0]).toMatchObject({
      target: null,
      targetSetHere: false,
    });
  });

  it('without a salary, fills one period to the end of the month', () => {
    const result = autoBudget({ budget: budget(), schedules: [], paid: new Map(), today: '2026-12-15' });
    expect(result.periods).toEqual([{ start: '2026-12-15', end: '2026-12-31', month: '2026-12' }]);
    expect(result.assigned).toBe(13000);
    expect(result.left).toBe(480000 - 13000);
  });

  it('does nothing without money to assign', () => {
    const overspent = budget({ assignments: [{ month: '2026-12', categoryId: 'fun', amount: 900000 }] });
    const result = autoBudget({ budget: overspent, schedules, paid, today: '2026-12-15' });
    expect(result).toEqual({ assignments: [], steps: [], periods: [], available: 0, assigned: 0, left: -400000 });
  });

  it('covers overspending this month first, top to bottom, and counts it towards the target', () => {
    const transactions = (income: number) => [
      { date: '2026-12-01', amount: income, categoryId: INCOME_CATEGORY_ID },
      // £200 assigned to groceries and £350 spent; £20 spent on fun with nothing assigned.
      { date: '2026-12-05', amount: -35000, categoryId: 'groceries' },
      { date: '2026-12-06', amount: -2000, categoryId: 'fun' },
    ];
    const overspent = budget({ transactions: transactions(500000) });
    const result = autoBudget({ budget: overspent, schedules: [], paid: new Map(), today: '2026-12-15' });
    expect(result.steps).toEqual([
      { month: '2026-12', categoryId: 'groceries', amount: 15000, reason: { kind: 'overspend', overspent: 15000 } },
      { month: '2026-12', categoryId: 'fun', amount: 2000, reason: { kind: 'overspend', overspent: 2000 } },
      // Groceries' £350 now covers its £300 target, so only the phone's is left.
      {
        month: '2026-12',
        categoryId: 'phone',
        amount: 3000,
        reason: { kind: 'target', date: '2026-12-31', rule: expect.objectContaining({ amount: 3000 }), goal: 3000, had: 0 },
      },
    ]);
    expect(result.left).toBe(500000 - 20000 - 20000);
    // Nothing is left to come out of January.
    const after = { ...overspent, assignments: [...overspent.assignments, ...result.assignments] };
    expect(computeBudget(after, '2027-01').readyToAssign).toBe(result.left);

    // With only £100 to assign, groceries gets it all and is still £50 short.
    const short = autoBudget({
      budget: budget({ transactions: transactions(30000) }),
      schedules: [],
      paid: new Map(),
      today: '2026-12-15',
    });
    expect(short.steps).toEqual([
      { month: '2026-12', categoryId: 'groceries', amount: 10000, reason: { kind: 'overspend', overspent: 15000 } },
    ]);
    expect(short.left).toBe(0);
  });

  it('leaves a payment the category already has the money for', () => {
    const shop = schedule('Shop', { amount: -5000, anchorDate: '2026-12-20', frequency: 'once', categoryId: 'groceries' });
    const result = autoBudget({ budget: budget(), schedules: [shop], paid: new Map(), today: '2026-12-15' });
    // Groceries has £100 of its £200 left, so the £50 shop needs nothing; only the targets get more.
    expect(result.steps.map((step) => step.reason.kind)).toEqual(['target', 'target']);
  });

  it('names the month a period spends most of its days in', () => {
    expect(periodMonth('2026-12-15', '2027-01-14')).toBe('2026-12');
    expect(periodMonth('2026-12-28', '2027-01-27')).toBe('2027-01');
    expect(periodMonth('2027-01-30', '2027-02-02')).toBe('2027-02');
  });
});
