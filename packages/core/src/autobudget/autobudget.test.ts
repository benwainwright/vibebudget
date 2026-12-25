import { describe, expect, it } from 'vitest';
import {
  INCOME_CATEGORY_ID,
  autoBudget,
  computeBudget,
  newlyOverfunded,
  periodMonth,
  type BudgetInput,
  type Category,
  type RecurringTransaction,
} from '../index.ts';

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
  targets: [target('phone', 3000), target('groceries', 30000)],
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
      // January needs money of its own for both refills, though nothing has been spent from December's £30 for the phone.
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
      rule: expect.objectContaining({ kind: 'monthly', amount: 30000 }) as unknown,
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
      // December's refills are taken to be spent in December, so January needs them again.
      { month: '2027-01', categoryId: 'phone', amount: 3000 },
      { month: '2027-01', categoryId: 'groceries', amount: 30000 },
    ]);
    expect(result.left).toBe(500000 - 60000 - 10000 - 196000);
    // December's £100 grocery overspend only comes out of January's Ready to Assign. Covering it takes
    // it out of December's instead, so it's counted once and what's left is right.
    expect(computeBudget(later, '2026-12').readyToAssign).toBe(500000 - 60000);
    expect(computeBudget(later, '2027-01').readyToAssign).toBe(500000 - 60000 - 10000);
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
    // Only a month that took over from an earlier month's target has one to go back to.
    expect(month('2026-12')?.targetBefore).toBeNull();
    expect(month('2027-01')?.targetBefore).toMatchObject({ kind: 'monthly', amount: 30000 });
    expect(month('2027-02')?.targetBefore).toMatchObject({ amount: 10000 });
    expect(month('2027-03')?.targetBefore).toBeNull();
    expect(computeBudget(budget({ targets: [] }), '2026-12').groups[0]?.categories[0]).toMatchObject({
      target: null,
      targetSetHere: false,
    });
  });

  describe('money left over from this month, for the next', () => {
    const dec = '2026-12';
    const jan = '2027-01';
    const feb = '2027-02';
    const rent = (amount: number) => schedule('Rent', { amount, anchorDate: '2027-01-10', categoryId: 'rent' });
    const setup = (overrides: Partial<BudgetInput>) =>
      budget({ targets: [], assignments: [{ month: dec, categoryId: 'rent', amount: 10000 }], ...overrides });
    const income = { date: '2026-12-01', amount: 500000, categoryId: INCOME_CATEGORY_ID };
    const spent = { date: '2026-12-05', amount: -1000, categoryId: 'rent' };
    const refill = [target('rent', 10000)];
    const weekly = [{ ...target('rent', 2500), kind: 'weekly' as const, dueDate: '2026-12-07', unit: 'week' as const }];
    const add = [{ ...target('rent', 10000), mode: 'add' as const }];
    const line = (input: BudgetInput, month: string) =>
      computeBudget(input, month, dec).groups[0]!.categories.find((found) => found.id === 'rent')!;
    /** What auto budget gives rent in each month. */
    const gives = (input: BudgetInput, bills = [rent(-10000)]) =>
      autoBudget({ budget: input, schedules: [schedules[0]!, ...bills], paid: new Map(), today: '2026-12-15', maxPeriods: 3 })
        .assignments.filter((entry) => entry.categoryId === 'rent')
        .map((entry) => [entry.month, entry.amount]);

    it('doesn’t count for a monthly refill, even with nothing spent from it', () => {
      const input = setup({ targets: refill, transactions: [income] });
      expect(line(input, dec)).toMatchObject({ available: 10000, targetFunded: 10000, leftoverNotCounted: 0 });
      for (const month of [jan, feb]) {
        expect(line(input, month)).toMatchObject({ target: 10000, targetFunded: 0, leftoverNotCounted: 10000 });
      }
      for (const bills of [[], [rent(-10000)]]) {
        expect(gives(input, bills)).toEqual([
          [jan, 10000],
          [feb, 10000],
        ]);
      }
    });

    it('counts for a monthly refill once the month comes, and auto budget takes back what’s too much', () => {
      const assignments = [dec, jan].map((month) => ({ month, categoryId: 'rent', amount: 10000 }));
      const input = setup({ targets: refill, transactions: [income], assignments });
      expect(line(input, jan)).toMatchObject({ available: 20000, targetFunded: 10000, leftoverNotCounted: 10000 });
      expect(computeBudget(input, jan).groups[0]!.categories.find((found) => found.id === 'rent')).toMatchObject({
        available: 20000,
        targetFunded: 20000,
        leftoverNotCounted: 0,
      });
      const { steps, freed } = autoBudget({ budget: input, schedules: [], paid: new Map(), today: '2027-01-01' });
      expect(freed).toBe(10000);
      expect(steps[0]).toMatchObject({
        month: jan,
        categoryId: 'rent',
        amount: -10000,
        reason: { kind: 'overfunded', goal: 10000, had: 20000 },
      });
    });

    it('counts for a weekly refill nothing has been spent from, for that one month', () => {
      const input = setup({ targets: weekly, transactions: [income] });
      expect(line(input, jan)).toMatchObject({ target: 10000, targetFunded: 10000, leftoverNotCounted: 0 });
      expect(line(input, feb)).toMatchObject({ target: 10000, targetFunded: 0, leftoverNotCounted: 10000 });
      expect(gives(input, [])).toEqual([[feb, 10000]]);
    });

    it('doesn’t count for a weekly refill that’s been spent from, even with enough left', () => {
      const input = setup({
        targets: weekly,
        transactions: [income, spent],
        assignments: [{ month: '2026-11', categoryId: 'rent', amount: 11000 }],
      });
      expect(line(input, dec)).toMatchObject({ available: 10000, targetFunded: 11000, leftoverNotCounted: 0 });
      expect(line(input, jan)).toMatchObject({ available: 10000, targetFunded: 0, leftoverNotCounted: 10000 });
      expect(gives(input, [])).toContainEqual([jan, 10000]);
    });

    it('doesn’t count towards bills in a category whose target sets more aside', () => {
      const input = setup({ targets: add, transactions: [income] });
      expect(line(input, jan)).toMatchObject({ available: 10000, targetFunded: 0, leftoverNotCounted: 10000 });
      expect(gives(input)).toEqual([
        [jan, 10000],
        [feb, 10000],
      ]);
    });

    it('without a target, tops the category up to what its bills need, counting what this month’s don’t', () => {
      const bill = (id: string, amount: number, anchorDate: string, query = '') =>
        schedule(id, { amount, anchorDate, query, categoryId: 'rent' });
      const holding = (amount: number, more: Partial<BudgetInput> = {}) =>
        setup({ assignments: [{ month: dec, categoryId: 'rent', amount }], transactions: [income], ...more });
      expect(line(holding(10000), jan)).toMatchObject({ available: 10000, leftoverNotCounted: 0 });
      // All January needs is there, then only what February needs.
      expect(gives(holding(10000))).toEqual([[feb, 10000]]);
      expect(gives(holding(4000))).toEqual([
        [jan, 6000],
        [feb, 10000],
      ]);

      // £15.99 of the £25.98 is for the 27th; the £9.99 was for one since cancelled, so goes towards January.
      const tv = [bill('Disney', -1599, '2026-12-27'), bill('Now TV', -999, '2026-12-27', 'date <= 2026-12-14')];
      const months = [
        [jan, 600],
        [feb, 1599],
      ];
      expect(gives(holding(2598), tv)).toEqual(months);
      // Running it again adds nothing.
      const assignments = [[dec, 2598] as const, ...(months as [string, number][])].map(([month, amount]) => ({
        month,
        categoryId: 'rent',
        amount,
      }));
      expect(gives(holding(0, { assignments }), tv)).toEqual([]);
      // What neither month needs goes back, and February gets what it needs.
      expect(gives(holding(50000), tv)).toEqual([
        [dec, -46802],
        [feb, 1599],
      ]);
    });

    it('keeps what a late bill needs out of what counts for the next month', () => {
      const late = schedule('Late', { frequency: 'once', amount: -4000, anchorDate: '2026-12-05', categoryId: 'rent' });
      const january = schedule('January', { frequency: 'once', amount: -10000, anchorDate: '2027-01-10', categoryId: 'rent' });
      const input = setup({ transactions: [income] });
      expect(gives(input, [late, january])).toEqual([[jan, 4000]]);
      const paid = new Map([['Late', ['2026-12-05']]]);
      const { assignments } = autoBudget({ budget: input, schedules: [schedules[0]!, late, january], paid, today: '2026-12-15' });
      expect(assignments).toEqual([]);
    });

    it('counts what was there before a longer target starts', () => {
      const targets = [{ ...target('rent', 20000, jan), kind: 'yearly' as const, dueDate: '2027-01-10', unit: 'year' as const }];
      const input = setup({ targets, transactions: [income] });
      expect(line(input, jan)).toMatchObject({ target: 10000, targetFunded: 0, leftoverNotCounted: 0 });
      expect(gives(input, [])).toContainEqual([jan, 10000]);
    });

    it('counts for a longer target, which is saved up on purpose', () => {
      const targets = [
        { ...target('rent', 20000, dec), mode: 'add' as const, kind: 'yearly' as const, dueDate: '2027-01-10', unit: 'year' as const },
      ];
      const input = setup({ targets, transactions: [income] });
      expect(line(input, jan)).toMatchObject({ target: 10000, targetFunded: 0, leftoverNotCounted: 0 });
      // The £200 bill takes January's £100 and the £100 saved.
      expect(
        gives(input, [schedule('Rent', { frequency: 'yearly', amount: -20000, anchorDate: '2027-01-10', categoryId: 'rent' })]),
      ).toContainEqual([jan, 10000]);
    });
  });

  describe('targets due early next month, before the next pay day', () => {
    // Paid every four weeks, so 16 December's pay has to last until 12 January.
    const pay = schedule('Salary', {
      amount: 300000,
      anchorDate: '2026-12-16',
      frequency: 'every 4 weeks',
      isSalary: true,
      categoryId: INCOME_CATEGORY_ID,
    });
    const rent = schedule('Rent', { amount: -100000, anchorDate: '2027-01-20', categoryId: 'rent' });
    // Due every Friday: five times in January, and on the 1st and 8th before the next pay.
    const weekly = { ...target('fun', 1000, '2027-01'), kind: 'weekly' as const, dueDate: '2027-01-01', unit: 'week' as const };
    const gives = (income: number, targets: BudgetInput['targets'] = [weekly, target('phone', 3000, '2027-01')]) =>
      autoBudget({
        budget: budget({
          assignments: [],
          targets,
          transactions: [{ date: '2026-12-01', amount: income, categoryId: INCOME_CATEGORY_ID }],
        }),
        schedules: [pay, rent],
        paid: new Map(),
        today: '2026-12-16',
        maxPeriods: 2,
      });

    it('are funded before payments the next pay could cover', () => {
      const { periods, assignments } = gives(10000);
      expect(periods).toEqual([
        { start: '2026-12-16', end: '2027-01-12', month: '2026-12' },
        { start: '2027-01-13', end: '2027-02-09', month: '2027-01' },
      ]);
      // The phone's is due on the 31st, so it waits.
      expect(assignments).toEqual([
        { month: '2027-01', categoryId: 'fun', amount: 2000 },
        { month: '2027-01', categoryId: 'rent', amount: 8000 },
      ]);
    });

    it('come after the targets of the month the pay mostly covers', () => {
      expect(gives(4000, [weekly, target('phone', 3000)]).assignments).toEqual([
        { month: '2026-12', categoryId: 'phone', amount: 3000 },
        { month: '2027-01', categoryId: 'fun', amount: 1000 },
      ]);
    });

    it('aren’t funded twice once their month’s turn comes', () => {
      expect(gives(500000).assignments).toEqual([
        { month: '2027-01', categoryId: 'fun', amount: 5000 },
        { month: '2027-01', categoryId: 'rent', amount: 100000 },
        { month: '2027-01', categoryId: 'phone', amount: 3000 },
        // The second pay has to last until 9 February.
        { month: '2027-02', categoryId: 'fun', amount: 1000 },
      ]);
    });

    it('leave a longer target’s share for its month’s turn', () => {
      const yearly = { ...target('car', 12000, '2027-01'), kind: 'yearly' as const, dueDate: '2027-01-05', unit: 'year' as const };
      expect(gives(10000, [yearly]).assignments).toEqual([{ month: '2027-01', categoryId: 'rent', amount: 10000 }]);
    });
  });

  describe('a pay period that runs into the next month', () => {
    const today = '2026-12-27';
    const pay = schedule('Salary', { amount: 300000, anchorDate: '2026-12-21', isSalary: true, categoryId: INCOME_CATEGORY_ID });
    const income = { date: '2026-12-01', amount: 500000, categoryId: INCOME_CATEGORY_ID };
    const gives = (overrides: Partial<BudgetInput>, bills: RecurringTransaction[] = []) =>
      autoBudget({
        budget: budget({ assignments: [], transactions: [income], ...overrides }),
        schedules: [pay, ...bills],
        paid: new Map(),
        today,
        maxPeriods: 1,
      }).assignments.map((entry) => [entry.month, entry.categoryId, entry.amount]);

    it('counts what it gives this month for a longer target towards next month’s share', () => {
      // £120 by 11 January: half in each month, not half and then all of it.
      const targets = [{ ...target('car', 12000, '2026-12'), kind: 'custom' as const, dueDate: '2027-01-11', repeat: false }];
      expect(gives({ targets })).toEqual([
        ['2026-12', 'car', 6000],
        ['2027-01', 'car', 6000],
      ]);
    });

    it('takes what it gives for a longer target due this month to be spent by the next', () => {
      const targets = [{ ...target('car', 12000, '2026-12'), kind: 'yearly' as const, dueDate: '2026-12-30', unit: 'year' as const }];
      expect(gives({ targets })).toEqual([
        ['2026-12', 'car', 12000],
        ['2027-01', 'car', 1000],
      ]);
    });

    it('counts it for next month’s weekly refill, when nothing has been spent', () => {
      const targets = [{ ...target('car', 2500), kind: 'weekly' as const, dueDate: '2026-12-07', unit: 'week' as const }];
      // Four Mondays in each month.
      expect(gives({ targets })).toEqual([['2026-12', 'car', 10000]]);
    });

    it('doesn’t pay next month’s bills with what it gives this month', () => {
      const targets = [target('car', 5000)];
      const bills = [schedule('Tax', { frequency: 'once', amount: -5000, anchorDate: '2027-01-22', categoryId: 'car' })];
      const { assignments } = autoBudget({
        budget: budget({ assignments: [], transactions: [income], targets }),
        schedules: [pay, ...bills],
        paid: new Map(),
        today,
        maxPeriods: 2,
      });
      expect(assignments.filter((entry) => entry.month === '2027-01')).toEqual([{ month: '2027-01', categoryId: 'car', amount: 5000 }]);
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

  it('takes a longer target’s money as spent once it’s due, less what this month’s spending and payments already took', () => {
    const car = (date: string, amount: number) => ({ date, amount, categoryId: 'car' });
    const run = (transactions: BudgetInput['transactions'], bills: RecurringTransaction[]) =>
      autoBudget({
        budget: budget({
          targets: [{ ...target('car', 12000, '2026-12'), mode: 'add', kind: 'yearly', dueDate: '2026-12-20', unit: 'year' }],
          // £30 from before the target, which it doesn't count, and all of its £120.
          assignments: [
            { month: '2026-11', categoryId: 'car', amount: 3000 },
            { month: '2026-12', categoryId: 'car', amount: 12000 },
          ],
          transactions: [{ date: '2026-12-01', amount: 100000, categoryId: INCOME_CATEGORY_ID }, ...transactions],
        }),
        schedules: [
          schedules[0]!,
          ...bills,
          schedule('MOT', { frequency: 'once', amount: -5000, anchorDate: '2027-01-10', categoryId: 'car' }),
        ],
        paid: new Map(),
        today: '2026-12-15',
        maxPeriods: 2,
      }).assignments.filter((entry) => entry.categoryId === 'car');
    // Of the £150, £120 goes in December either way, so January's £50 payment has £30 of it.
    const january = [{ month: '2027-01', categoryId: 'car', amount: 2000 }];
    expect(run([], [])).toEqual(january);
    expect(run([car('2026-12-05', -4000)], [])).toEqual(january);
    const service = schedule('Service', { frequency: 'once', amount: -3000, anchorDate: '2026-12-18', categoryId: 'car' });
    expect(run([car('2026-12-05', -4000)], [service])).toEqual(january);
  });

  it('doesn’t take this month’s spending off a longer target due in a later month', () => {
    const result = autoBudget({
      budget: budget({
        targets: [{ ...target('car', 12000, '2026-12'), mode: 'add', kind: 'yearly', dueDate: '2027-01-20', unit: 'year' }],
        // £40 from before went in December. January's £120 is all there, and all goes.
        assignments: [
          { month: '2026-11', categoryId: 'car', amount: 4000 },
          { month: '2026-12', categoryId: 'car', amount: 12000 },
        ],
        transactions: [
          { date: '2026-12-01', amount: 100000, categoryId: INCOME_CATEGORY_ID },
          { date: '2026-12-05', amount: -4000, categoryId: 'car' },
        ],
      }),
      schedules: [schedules[0]!, schedule('MOT', { frequency: 'once', amount: -5000, anchorDate: '2027-02-10', categoryId: 'car' })],
      paid: new Map(),
      today: '2026-12-15',
      maxPeriods: 3,
    });
    expect(result.assignments).toEqual([{ month: '2027-02', categoryId: 'car', amount: 5000 }]);
  });

  it('funds a payment due the day before pay day out of the money there is now', () => {
    const eve = schedule('Eve', { frequency: 'once', amount: -7000, anchorDate: '2026-12-27', categoryId: 'fun' });
    const result = autoBudget({
      budget: budget({ targets: [target('groceries', 20000)] }),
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
    expect(result.assigned).toBe(13000);
    expect(result.left).toBe(480000 - 13000);
  });

  it('does nothing without money to assign', () => {
    const overspent = budget({ assignments: [{ month: '2026-12', categoryId: 'fun', amount: 900000 }] });
    const result = autoBudget({ budget: overspent, schedules, paid, today: '2026-12-15' });
    expect(result).toEqual({ assignments: [], steps: [], periods: [], freed: 0, available: 0, assigned: 0, left: -400000 });
  });

  describe('taking money back from overfunded categories', () => {
    const december = (categoryId: string, amount: number) => ({ month: '2026-12', categoryId, amount });
    const income = { date: '2026-12-01', amount: 100000, categoryId: INCOME_CATEGORY_ID };
    const run = (overrides: Partial<BudgetInput>, more: Partial<Parameters<typeof autoBudget>[0]> = {}) =>
      autoBudget({ budget: budget(overrides), schedules: [], paid: new Map(), today: '2026-12-15', ...more });
    const takenBack = (result: ReturnType<typeof autoBudget>) =>
      result.steps.filter((step) => step.reason.kind === 'overfunded').map((step) => [step.categoryId, step.amount]);

    it('does it before anything else, so the money covers overspending', () => {
      // Everything is assigned: £80 to the phone, whose target is £30, and the rest to rent, which needs it all.
      const overrides = {
        targets: [target('phone', 3000), target('rent', 92000)],
        assignments: [december('phone', 8000), december('rent', 92000)],
        transactions: [income, { date: '2026-12-05', amount: -4000, categoryId: 'fun' }],
      };
      const result = run(overrides);
      expect(result.steps).toEqual([
        {
          month: '2026-12',
          categoryId: 'phone',
          amount: -5000,
          reason: { kind: 'overfunded', rule: expect.objectContaining({ amount: 3000 }) as unknown, goal: 3000, had: 8000 },
        },
        { month: '2026-12', categoryId: 'fun', amount: 4000, reason: { kind: 'overspend', overspent: 4000 } },
      ]);
      expect(result.assignments).toEqual([december('phone', -5000), december('fun', 4000)]);
      expect(result).toMatchObject({ freed: 5000, available: 5000, assigned: 4000, left: 1000 });

      // Ready to Assign agrees, and running it again takes nothing more.
      const after = { ...overrides, assignments: [...overrides.assignments, ...result.assignments] };
      expect(computeBudget(budget(after), '2026-12').readyToAssign).toBe(1000);
      expect(run(after).steps).toEqual([]);
    });

    it('has nothing to cover overspending with when next month already has it all', () => {
      const result = run({
        targets: [target('rent', 60000)],
        assignments: [december('rent', 60000), { month: '2027-01', categoryId: 'rent', amount: 40000 }],
        transactions: [income, { date: '2026-12-05', amount: -4000, categoryId: 'fun' }],
      });
      expect(result).toMatchObject({ available: 0, assigned: 0, left: 0, steps: [] });
    });

    it('takes it back even when that only makes Ready to Assign less negative', () => {
      const result = run({
        targets: [target('phone', 3000), target('rent', 102000)],
        assignments: [december('phone', 8000), december('rent', 102000)],
        transactions: [income],
      });
      expect(result.assignments).toEqual([december('phone', -5000)]);
      expect(result).toMatchObject({ freed: 5000, available: 0, assigned: 0, left: -5000 });
    });

    it('only takes back money that hasn’t been spent', () => {
      const transactions = [income, { date: '2026-12-05', amount: -6000, categoryId: 'phone' }];
      expect(takenBack(run({ targets: [target('phone', 3000)], assignments: [december('phone', 8000)], transactions }))).toEqual([
        ['phone', -2000],
      ]);
    });

    it('doesn’t count money scheduled to come into the category as already there', () => {
      const result = run(
        {
          targets: [target('phone', 3000)],
          assignments: [december('phone', 8000)],
          transactions: [income, { date: '2026-12-05', amount: -6000, categoryId: 'phone' }],
        },
        { schedules: [schedule('Cashback', { frequency: 'once', amount: 1000, anchorDate: '2026-12-20', categoryId: 'phone' })] },
      );
      expect(takenBack(result)).toEqual([['phone', -2000]]);
    });

    it('counts last month’s leftovers for a target that refills, not for one that sets more aside', () => {
      const assignments = [{ month: '2026-11', categoryId: 'phone', amount: 5000 }, december('phone', 3000)];
      const transactions = [income];
      expect(takenBack(run({ targets: [target('phone', 3000)], assignments, transactions }))).toEqual([['phone', -5000]]);
      expect(takenBack(run({ targets: [{ ...target('phone', 3000), mode: 'add' }], assignments, transactions }))).toEqual([]);
    });

    it('leaves saving ahead for a longer target until it has more than the whole amount', () => {
      const yearly = { ...target('car', 60000), kind: 'yearly' as const, dueDate: '2027-06-01', unit: 'year' as const };
      const car = (amount: number) => takenBack(run({ targets: [yearly], assignments: [december('car', amount)], transactions: [income] }));
      expect(car(60000)).toEqual([]);
      expect(car(70000)).toEqual([['car', -10000]]);
    });

    it('doesn’t give back what it has just taken from a longer target', () => {
      // £410 saved towards £300, all of it before this month.
      const targets = [
        {
          ...target('car', 30000, '2026-11'),
          kind: 'yearly' as const,
          dueDate: '2027-06-10',
          unit: 'year' as const,
          mode: 'refill' as const,
        },
      ];
      const assignments = [{ month: '2026-11', categoryId: 'car', amount: 41000 }];
      const input = budget({
        targets,
        assignments,
        transactions: [{ date: '2026-11-01', amount: 100000, categoryId: INCOME_CATEGORY_ID }],
      });
      for (const snoozes of [[], [{ categoryId: 'car', month: '2026-12' }]]) {
        const run = { budget: { ...input, snoozes }, schedules: [], paid: new Map(), today: '2026-12-15' };
        const result = autoBudget(run);
        expect(result.assignments).toEqual([{ month: '2026-12', categoryId: 'car', amount: -11000 }]);
        // So running it again changes nothing.
        const after = { ...run.budget, assignments: [...assignments, ...result.assignments] };
        expect(autoBudget({ ...run, budget: after }).assignments).toEqual([]);
      }
    });

    describe('from a category with scheduled payments but no target', () => {
      const bill = (id: string, anchorDate: string, more: Partial<RecurringTransaction> = {}) =>
        schedule(id, { categoryId: 'subs', amount: -1000, anchorDate, ...more });
      const free = (amount: number, bills: RecurringTransaction[], paid: Record<string, string[]> = {}, more: object[] = []) =>
        takenBack(
          run(
            { assignments: [december('subs', amount), ...(more as ReturnType<typeof december>[])], transactions: [income] },
            { schedules: bills, paid: new Map(Object.entries(paid)) },
          ),
        );

      it('takes back what was set aside for a payment that has been cancelled', () => {
        const bills = [bill('Disney', '2026-12-27', { amount: -1599 }), bill('Now TV', '2026-12-07', { query: 'date <= 2026-12-14' })];
        const paid = { 'Now TV': ['2026-12-07'] };
        const january = (amount: number) => [{ month: '2027-01', categoryId: 'subs', amount }];
        expect(free(2598, bills, paid, january(1599))).toEqual([['subs', -999]]);
        expect(free(1599, bills, paid, january(1599))).toEqual([]);
        // January's payment goes on what's spare first, as far as January's own money doesn't cover it.
        expect(free(2598, bills, paid)).toEqual([]);
        expect(free(2598, bills, paid, january(1000))).toEqual([['subs', -400]]);
        expect(free(2598, bills, paid, january(-100))).toEqual([]);
        // Even with nothing else to pay.
        expect(free(999, bills.slice(1), paid)).toEqual([['subs', -999]]);
      });

      it('says what the payments need, and changes nothing the next time', () => {
        const overrides = { assignments: [december('subs', 3000)], transactions: [income] };
        const schedules = [bill('Disney', '2026-12-27', { frequency: 'once' })];
        const result = run(overrides, { schedules });
        expect(result.steps[0]).toEqual({
          month: '2026-12',
          categoryId: 'subs',
          amount: -2000,
          reason: { kind: 'overfunded', rule: null, goal: 1000, had: 3000 },
        });
        expect(run({ ...overrides, assignments: [...overrides.assignments, ...result.assignments] }, { schedules }).steps).toEqual([]);
      });

      it('keeps enough for late payments, and the next of ones that come round less than monthly', () => {
        // One for December, late, and one for January.
        expect(free(5000, [bill('Late', '2026-12-03')])).toEqual([['subs', -3000]]);
        expect(free(5000, [bill('Paid', '2026-12-03')], { Paid: ['2026-12-03'] })).toEqual([['subs', -4000]]);
        const long = [
          bill('Yearly', '2027-06-01', { frequency: 'yearly', amount: -3000 }),
          bill('Once', '2027-03-01', { frequency: 'once', amount: -500 }),
          bill('Every 3 years', '2029-01-01', { frequency: 'every 3 years', amount: -100 }),
        ];
        expect(free(5000, long)).toEqual([['subs', -1400]]);
        expect(free(2000, long)).toEqual([]);
      });

      it('leaves it alone when a payment’s amount isn’t known', () => {
        expect(free(5000, [bill('Vague', '2026-12-20', { amount: null }), bill('Known', '2026-12-21')])).toEqual([]);
      });

      it('takes it all back when none of them go out of it any more', () => {
        // Only money in, long over, or from elsewhere.
        expect(free(5000, [bill('Refund', '2026-12-20', { amount: 1000 })])).toEqual([['subs', -5000]]);
        expect(free(5000, [bill('Old', '2026-09-20', { frequency: 'once' })])).toEqual([['subs', -5000]]);
        expect(free(5000, [bill('Elsewhere', '2026-12-20', { categoryId: null })])).toEqual([['subs', -5000]]);
        // Part of a wage split into it, such as expenses paid back, isn't a payment out of it.
        const splits = [
          { categoryId: INCOME_CATEGORY_ID, amount: 295000 },
          { categoryId: 'subs', amount: 5000 },
        ];
        const wage = schedule('Wage', {
          amount: 300000,
          anchorDate: '2026-12-20',
          categoryId: INCOME_CATEGORY_ID,
          changes: [{ due: '2026-12-20', date: '2026-12-20', amount: 300000, splits }],
        });
        expect(free(5000, [wage])).toEqual([['subs', -5000]]);
      });
    });

    it('takes back everything from a category with neither a target nor scheduled payments', () => {
      expect(takenBack(run({ assignments: [december('fun', 9000)], transactions: [income] }))).toEqual([['fun', -9000]]);
      // Money that arrives in it counts too, such as rent for a parking space.
      const parking = { date: '2026-12-10', amount: 12500, categoryId: 'fun' };
      expect(takenBack(run({ assignments: [], transactions: [income, parking] }))).toEqual([['fun', -12500]]);
      // One whose target starts later is already being saved for.
      const later = target('fun', 20000, '2027-01');
      const gone = target('fun', null, '2027-01');
      expect(takenBack(run({ targets: [later], assignments: [december('fun', 9000)], transactions: [income] }))).toEqual([]);
      expect(takenBack(run({ targets: [gone], assignments: [december('fun', 9000)], transactions: [income] }))).toEqual([['fun', -9000]]);
    });

    it('treats a hidden category like any other', () => {
      const bill = schedule('Bill', { amount: -2000, anchorDate: '2026-12-20', categoryId: 'old' });
      const same = (overrides: Partial<BudgetInput>, schedules: RecurringTransaction[] = []) => {
        const shown = budget().categories.map((each) => ({ ...each, hidden: false }));
        const result = run(overrides, { schedules });
        expect(result.steps).not.toEqual([]);
        expect(result).toEqual(run({ ...overrides, categories: shown }, { schedules }));
        return result;
      };
      expect(takenBack(same({ targets: [], assignments: [december('old', 9000)], transactions: [income] }))).toEqual([['old', -9000]]);
      expect(takenBack(same({ targets: [target('old', 5000)], assignments: [december('old', 9000)], transactions: [income] }))).toEqual([
        ['old', -4000],
      ]);
      expect(same({ targets: [target('old', 5000)], assignments: [], transactions: [income] }, [bill]).assignments).toContainEqual(
        december('old', 5000),
      );
    });

    it('keeps enough for payments still to come, and ones that are late', () => {
      const overrides = { targets: [target('phone', 3000)], assignments: [december('phone', 20000)], transactions: [income] };
      const bill = (id: string, anchorDate: string, amount = -4000) =>
        schedule(id, { frequency: 'once', categoryId: 'phone', amount, anchorDate });
      const free = (...bills: RecurringTransaction[]) =>
        takenBack(run(overrides, { schedules: bills, paid: new Map([['Paid', ['2026-12-11']]]) }));
      expect(free()).toEqual([['phone', -17000]]);
      expect(free(bill('Due', '2026-12-20'))).toEqual([['phone', -16000]]);
      expect(free(bill('Due', '2026-12-20'), bill('Late', '2026-12-08'))).toEqual([['phone', -12000]]);
      expect(free(bill('Paid', '2026-12-10'))).toEqual([['phone', -17000]]);
      expect(free(schedule('Undated', { categoryId: 'phone', amount: -4000 }))).toEqual([['phone', -17000]]);
      expect(free(bill('Too much', '2026-12-20', -30000))).toEqual([]);

      // Up to the end of the month, or the day before the next pay day when that's later.
      const january = bill('January', '2027-01-05', -18000);
      const salary = (anchorDate: string) =>
        schedule('Salary', { amount: 300000, anchorDate, isSalary: true, categoryId: INCOME_CATEGORY_ID });
      expect(free(january)).toEqual([['phone', -17000]]);
      expect(free(january, salary('2026-12-28'))).toEqual([['phone', -17000]]);
      // A pay day on the last day of the month doesn't leave out a payment that same day.
      expect(free(bill('New Year’s Eve', '2026-12-31'), salary('2026-12-31'))).toEqual([['phone', -16000]]);
      expect(free(january, salary('2027-01-10'))).toEqual([['phone', -2000]]);
    });
  });

  describe('telling which categories new transactions left overfunded', () => {
    const income = { date: '2026-12-01', amount: 100000, categoryId: INCOME_CATEGORY_ID };
    const assigned = (amount: number) => [{ month: '2026-12', categoryId: 'phone', amount }];
    const bill = schedule('Bill', { frequency: 'once', categoryId: 'phone', amount: -3500, anchorDate: '2026-12-15' });
    const from = (transactions: BudgetInput['transactions'], paid: string[] = []) => ({ transactions, paid: new Map([['Bill', paid]]) });
    const newly = (amount: number, before: ReturnType<typeof from>, after: ReturnType<typeof from>) =>
      newlyOverfunded(
        {
          budget: budget({ targets: [target('phone', 2000)], assignments: assigned(amount), transactions: after.transactions }),
          paid: after.paid,
          schedules: [bill],
          today: '2026-12-15',
        },
        before,
      );
    const spent = (amount: number) => ({ date: '2026-12-15', amount: -amount, categoryId: 'phone' });

    it('finds one whose bill came to less than was set aside for it', () => {
      expect(newly(3500, from([income]), from([income, spent(3000)], ['2026-12-15']))).toEqual([{ categoryId: 'phone', amount: 500 }]);
      expect(newly(3500, from([income]), from([income, spent(3500)], ['2026-12-15']))).toEqual([]);
    });

    it('finds one that got a refund', () => {
      const before = from([income, spent(3500)], ['2026-12-15']);
      expect(newly(3500, before, from([...before.transactions, spent(-1000)], ['2026-12-15']))).toEqual([
        { categoryId: 'phone', amount: 1000 },
      ]);
    });

    it('leaves out one that already was, as when you gave it more yourself', () => {
      expect(newly(9000, from([income]), from([income, spent(3000)], ['2026-12-15']))).toEqual([]);
    });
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
        reason: { kind: 'target', date: '2026-12-31', rule: expect.objectContaining({ amount: 3000 }) as unknown, goal: 3000, had: 0 },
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

describe('bills and pay days around today', () => {
  const today = '2026-12-15';
  const plain = (extra: Partial<BudgetInput> = {}) =>
    budget({
      targets: [],
      assignments: [],
      transactions: [{ date: '2026-12-01', amount: 500000, categoryId: INCOME_CATEGORY_ID }],
      ...extra,
    });
  const steps = (result: ReturnType<typeof autoBudget>) => result.steps.map((step) => [step.categoryId, step.amount, step.reason.kind]);

  it('funds a late bill, rather than giving its money to the next one', () => {
    const bills = [
      schedule('Water', { amount: -5000, anchorDate: '2026-12-11', categoryId: 'subs' }),
      schedule('Netflix', { amount: -1000, anchorDate: '2026-12-20', categoryId: 'subs' }),
    ];
    const assignments = [{ month: '2026-12', categoryId: 'subs', amount: 2000 }];
    const result = autoBudget({ budget: plain({ assignments }), schedules: bills, paid: new Map(), today, maxPeriods: 1 });
    expect(result.steps).toEqual([
      expect.objectContaining({ amount: 3000, reason: { kind: 'payment', name: 'Water', date: '2026-12-11', cost: 5000, had: 2000 } }),
      expect.objectContaining({ amount: 1000, reason: { kind: 'payment', name: 'Netflix', date: '2026-12-20', cost: 1000, had: 0 } }),
    ]);
    // Paid, it needs nothing.
    const paidWater = new Map([['Water', ['2026-12-12']]]);
    expect(autoBudget({ budget: plain({ assignments }), schedules: bills, paid: paidWater, today, maxPeriods: 1 }).assigned).toBe(0);
  });

  it('has no pay days before a new job starts', () => {
    const job = schedule('New job', { amount: 300000, anchorDate: '2027-02-28', isSalary: true, categoryId: INCOME_CATEGORY_ID });
    const { periods } = autoBudget({ budget: plain({ targets: [target('fun', 100)] }), schedules: [job], paid: new Map(), today });
    expect(periods.slice(0, 2)).toEqual([
      { start: today, end: '2027-02-27', month: '2027-01' },
      { start: '2027-02-28', end: '2027-03-27', month: '2027-03' },
    ]);
  });

  it('leaves a category whose monthly target is snoozed alone, bills or not', () => {
    const snoozed = plain({
      targets: [target('subs', 6000)],
      assignments: [{ month: '2026-11', categoryId: 'subs', amount: 6000 }],
      snoozes: [{ categoryId: 'subs', month: '2026-12' }],
    });
    const bill = schedule('Netflix', { amount: -1000, anchorDate: '2026-12-20', categoryId: 'subs' });
    expect(steps(autoBudget({ budget: snoozed, schedules: [bill], paid: new Map(), today, maxPeriods: 1 }))).toEqual([]);
  });
});

describe('money taken out of a month still to come', () => {
  const salary = schedule('Salary', { amount: 300000, anchorDate: '2027-01-22', isSalary: true, categoryId: INCOME_CATEGORY_ID });
  const rent = schedule('Rent', { amount: -10000, anchorDate: '2026-12-29', categoryId: 'rent' });
  const income = { date: '2026-12-22', amount: 100000, categoryId: INCOME_CATEGORY_ID };
  const run = (overrides: Partial<BudgetInput>) => {
    const input = {
      budget: budget({ transactions: [income], ...overrides }),
      schedules: [salary, rent],
      paid: new Map(),
      today: '2026-12-24',
    };
    const result = autoBudget(input);
    const after = { ...input.budget, assignments: [...input.budget.assignments, ...result.assignments] };
    const at = (month: string) => computeBudget(after, month, '2026-12');
    const again = autoBudget({ ...input, budget: after });
    return { result, at, again };
  };

  it('is shared out too, so nothing is left in Ready to Assign', () => {
    // December was funded, then January and December were both reset: January took out what December had left it.
    const { result, at, again } = run({
      targets: [target('phone', 3000), target('groceries', 30000)],
      assignments: [
        { month: '2027-01', categoryId: 'rent', amount: -10000 },
        { month: '2027-01', categoryId: 'phone', amount: -3000 },
        { month: '2027-01', categoryId: 'groceries', amount: -20000 },
      ],
    });
    expect(result).toMatchObject({ available: 133000, assigned: 133000, left: 0 });
    for (const month of ['2026-12', '2027-01', '2027-02', '2027-03']) expect(at(month).readyToAssign).toBe(0);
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
    const yearly = { ...target('car', 410000, '2026-12'), kind: 'yearly' as const, dueDate: '2026-12-31', unit: 'year' as const };
    const water = schedule('Water', { amount: -90000, anchorDate: '2027-02-10', categoryId: 'subs' });
    const input = {
      budget: budget({
        targets: [yearly],
        assignments: [
          { month: '2026-12', categoryId: 'car', amount: 410000 },
          { month: '2027-02', categoryId: 'car', amount: -34167 },
        ],
        transactions: [
          { ...income, amount: 500000 },
          { date: '2026-12-23', amount: -410000, categoryId: 'car' },
        ],
      }),
      schedules: [{ ...salary, anchorDate: '2026-12-28' }, water],
      paid: new Map(),
      today: '2026-12-24',
    };
    const result = autoBudget(input);
    // January's share stays saved, and only what's left goes to February's bill.
    expect(result.steps).toMatchObject([
      { month: '2027-01', categoryId: 'car', amount: 34167, reason: { kind: 'target' } },
      { month: '2027-02', categoryId: 'car', amount: 34167, reason: { kind: 'target', goal: 0, had: -34167 } },
      { month: '2027-02', categoryId: 'subs', amount: 90000 - 34167, reason: { kind: 'payment' } },
    ]);
    const after = { ...input.budget, assignments: [...input.budget.assignments, ...result.assignments] };
    const [car] = computeBudget(after, '2027-02', '2026-12').groups[0]!.categories.filter(({ id }) => id === 'car');
    // So the month asks for its own share, not double.
    expect(car).toMatchObject({ assigned: 0, available: 34167, targetLikely: 34167, targetFunded: 0 });
    expect(result.left).toBe(0);
  });

  it('gives a snoozed target back only what was taken out', () => {
    const { result } = run({
      targets: [target('phone', 3000)],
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
      targets: [target('phone', 3000)],
      transactions: [
        { ...income, amount: 1000 },
        { date: '2026-12-23', amount: -6000, categoryId: 'groceries' },
      ],
      assignments: [{ month: '2027-01', categoryId: 'subs', amount: -9000 }],
    });
    // £10 of the £60 is covered now, and the other £50 comes out of January's £90.
    expect(result.steps[0]).toMatchObject({ categoryId: 'groceries', amount: 1000 });
    expect(result.assignments.reduce((total, { month, amount }) => total + (month > '2026-12' ? amount : 0), 0)).toBe(4000);
    expect(at('2026-12').readyToAssign).toBe(0);
  });
});
