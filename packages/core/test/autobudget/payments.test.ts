import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  type BudgetInput,
  computeBudget,
  INCOME_CATEGORY_ID,
  periodMonth,
  type RecurringTransaction,
} from '#src/index.ts';
import {
  budget,
  paid,
  run,
  schedule,
  schedules,
  steps,
  target,
} from '#test/support/auto-budget.ts';
import { bill, december, january, takenBack } from '#test/support/taking-back.ts';

describe('autoBudget, taking money back', () => {
  const income = { date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID };

  const free = ({
    amount,
    bills,
    paid = {},
    more = [],
  }: {
    amount: number;
    bills: RecurringTransaction[];
    paid?: Record<string, string[]>;
    more?: object[];
  }) => {
    const assignments = [december('subs', amount), ...(more as ReturnType<typeof december>[])];
    const paidDates = new Map(Object.entries(paid));
    return takenBack(
      run({ assignments, transactions: [income] }, { schedules: bills, paid: paidDates }),
    );
  };

  describe('from a category with scheduled payments but no target', () => {
    it('takes back what was set aside for a payment that has been cancelled', () => {
      const bills = [
        bill({ id: 'Disney', anchorDate: '2026-12-27', more: { amount: -1599 } }),
        bill({ id: 'Now TV', anchorDate: '2026-12-07', more: { query: 'date <= 2026-12-14' } }),
      ];
      const paid = { 'Now TV': ['2026-12-07'] };
      expect(free({ amount: 2598, bills, paid, more: january(1599) })).toEqual([['subs', -999]]);
      expect(free({ amount: 1599, bills, paid, more: january(1599) })).toEqual([]);

      expect(free({ amount: 2598, bills, paid })).toEqual([]);
      expect(free({ amount: 2598, bills, paid, more: january(1000) })).toEqual([['subs', -400]]);
      expect(free({ amount: 2598, bills, paid, more: january(-100) })).toEqual([]);

      expect(free({ amount: 999, bills: bills.slice(1), paid })).toEqual([['subs', -999]]);
    });

    it('says what the payments need, and changes nothing the next time', () => {
      const overrides = { assignments: [december('subs', 3000)], transactions: [income] };
      const schedules = [
        bill({ id: 'Disney', anchorDate: '2026-12-27', more: { frequency: 'once' } }),
      ];
      const result = run(overrides, { schedules });
      expect(result.steps[0]).toEqual({
        month: '2026-12',
        categoryId: 'subs',
        amount: -2000,
        reason: { kind: 'overfunded', rule: null, goal: 1000, had: 3000 },
      });
      expect(
        run(
          { ...overrides, assignments: [...overrides.assignments, ...result.assignments] },
          { schedules },
        ).steps,
      ).toEqual([]);
    });

    it('keeps enough for late payments, and the next of ones that come round less than monthly', () => {
      expect(
        free({ amount: 5000, bills: [bill({ id: 'Late', anchorDate: '2026-12-03' })] }),
      ).toEqual([['subs', -3000]]);
      expect(
        free({
          amount: 5000,
          bills: [bill({ id: 'Paid', anchorDate: '2026-12-03' })],
          paid: { Paid: ['2026-12-03'] },
        }),
      ).toEqual([['subs', -4000]]);
      const long = [
        bill({
          id: 'Yearly',
          anchorDate: '2027-06-01',
          more: { frequency: 'yearly', amount: -3000 },
        }),
        bill({ id: 'Once', anchorDate: '2027-03-01', more: { frequency: 'once', amount: -500 } }),
        bill({
          id: 'Every 3 years',
          anchorDate: '2029-01-01',
          more: { frequency: 'every 3 years', amount: -100 },
        }),
      ];
      expect(free({ amount: 5000, bills: long })).toEqual([['subs', -1400]]);
      expect(free({ amount: 2000, bills: long })).toEqual([]);
    });

    it('leaves it alone when a payment’s amount isn’t known', () => {
      expect(
        free({
          amount: 5000,
          bills: [
            bill({ id: 'Vague', anchorDate: '2026-12-20', more: { amount: null } }),
            bill({ id: 'Known', anchorDate: '2026-12-21' }),
          ],
        }),
      ).toEqual([]);
    });

    it('takes it all back when none of them go out of it any more', () => {
      expect(
        free({
          amount: 5000,
          bills: [bill({ id: 'Refund', anchorDate: '2026-12-20', more: { amount: 1000 } })],
        }),
      ).toEqual([['subs', -5000]]);
      expect(
        free({
          amount: 5000,
          bills: [bill({ id: 'Old', anchorDate: '2026-09-20', more: { frequency: 'once' } })],
        }),
      ).toEqual([['subs', -5000]]);
      expect(
        free({
          amount: 5000,
          bills: [bill({ id: 'Elsewhere', anchorDate: '2026-12-20', more: { categoryId: null } })],
        }),
      ).toEqual([['subs', -5000]]);

      const splits = [
        { categoryId: INCOME_CATEGORY_ID, amount: 295_000 },
        { categoryId: 'subs', amount: 5000 },
      ];
      const wage = schedule('Wage', {
        amount: 300_000,
        anchorDate: '2026-12-20',
        categoryId: INCOME_CATEGORY_ID,
        changes: [{ due: '2026-12-20', date: '2026-12-20', amount: 300_000, splits }],
      });
      expect(free({ amount: 5000, bills: [wage] })).toEqual([['subs', -5000]]);
    });
  });
});

const plain = (extra: Partial<BudgetInput> = {}) =>
  budget({
    targets: [],
    assignments: [],
    transactions: [{ date: '2026-12-01', amount: 500_000, categoryId: INCOME_CATEGORY_ID }],
    ...extra,
  });

describe('bills and pay days around today', () => {
  const today = '2026-12-15';

  it('funds a late bill, rather than giving its money to the next one', () => {
    const bills = [
      schedule('Water', { amount: -5000, anchorDate: '2026-12-11', categoryId: 'subs' }),
      schedule('Netflix', { amount: -1000, anchorDate: '2026-12-20', categoryId: 'subs' }),
    ];
    const assignments = [{ month: '2026-12', categoryId: 'subs', amount: 2000 }];
    const result = autoBudget({
      budget: plain({ assignments }),
      schedules: bills,
      paid: new Map(),
      today,
      maxPeriods: 1,
    });
    expect(result.steps).toEqual([
      expect.objectContaining({
        amount: 3000,
        reason: { kind: 'payment', name: 'Water', date: '2026-12-11', cost: 5000, had: 2000 },
      }),
      expect.objectContaining({
        amount: 1000,
        reason: { kind: 'payment', name: 'Netflix', date: '2026-12-20', cost: 1000, had: 0 },
      }),
    ]);

    const paidWater = new Map([['Water', ['2026-12-12']]]);
    expect(
      autoBudget({
        budget: plain({ assignments }),
        schedules: bills,
        paid: paidWater,
        today,
        maxPeriods: 1,
      }).assigned,
    ).toBe(0);
  });

  it('has no pay days before a new job starts', () => {
    const job = schedule('New job', {
      amount: 300_000,
      anchorDate: '2027-02-28',
      isSalary: true,
      categoryId: INCOME_CATEGORY_ID,
    });
    const { periods } = autoBudget({
      budget: plain({ targets: [target({ categoryId: 'fun', amount: 100 })] }),
      schedules: [job],
      paid: new Map(),
      today,
    });
    expect(periods.slice(0, 2)).toEqual([
      { start: today, end: '2027-02-27', month: '2027-01' },
      { start: '2027-02-28', end: '2027-03-27', month: '2027-03' },
    ]);
  });

  it('leaves a category whose monthly target is snoozed alone, bills or not', () => {
    const snoozed = plain({
      targets: [target({ categoryId: 'subs', amount: 6000 })],
      assignments: [{ month: '2026-11', categoryId: 'subs', amount: 6000 }],
      snoozes: [{ categoryId: 'subs', month: '2026-12' }],
    });
    const bill = schedule('Netflix', {
      amount: -1000,
      anchorDate: '2026-12-20',
      categoryId: 'subs',
    });
    const result = autoBudget({
      budget: snoozed,
      schedules: [bill],
      paid: new Map(),
      today,
      maxPeriods: 1,
    });
    expect(steps(result)).toEqual([]);
  });
});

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
      result.steps.map((step) => [
        step.month,
        step.categoryId,
        step.amount,
        step.reason.kind === 'payment' ? step.reason.name : 'target',
      ]),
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
    expect(result.assignments).toContainEqual({
      month: '2027-01',
      categoryId: 'rent',
      amount: 100_000,
    });

    expect(result.steps[0]?.reason).toEqual({
      kind: 'payment',
      name: 'Rent',
      date: '2026-12-20',
      cost: 100_000,
      had: 0,
    });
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
    const later = budget({
      assignments: [{ month: '2027-01', categoryId: 'rent', amount: 60_000 }],
    });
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
    expect(computeBudget({ input: later, month: '2027-01' }).readyToAssign).toBe(
      500_000 - 60_000 - 10_000,
    );
    const after = { ...later, assignments: [...later.assignments, ...result.assignments] };
    expect(computeBudget({ input: after, month: '2026-12' }).readyToAssign).toBe(result.left);
  });

  it('counts money left over from last month towards the target', () => {
    const result = autoBudget({
      budget: budget({
        assignments: [{ month: '2026-11', categoryId: 'groceries', amount: 25_000 }],
      }),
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
    const result = autoBudget({
      budget: budget({ targets }),
      schedules: schedules.slice(0, 1),
      paid,
      today: '2026-12-15',
      maxPeriods: 3,
    });
    expect(result.assignments.filter((entry) => entry.categoryId === 'groceries')).toEqual([
      { month: '2026-12', categoryId: 'groceries', amount: 10_000 },

      { month: '2027-01', categoryId: 'groceries', amount: 10_000 },
    ]);
    expect(
      result.assignments
        .filter((entry) => entry.categoryId === 'phone')
        .map((entry) => entry.amount),
    ).toEqual([3000, 3000, 3000]);

    const month = (name: string) =>
      computeBudget({ input: budget({ targets }), month: name }).groups[0]?.categories.find(
        (line) => line.id === 'groceries',
      );
    expect(month('2026-12')).toMatchObject({ target: 30_000, targetSetHere: false });
    expect(month('2027-01')).toMatchObject({ target: 10_000, targetSetHere: true });
    expect(month('2027-03')).toMatchObject({ target: null, targetSetHere: false });

    expect(month('2026-12')?.targetBefore).toBeNull();
    expect(month('2027-01')?.targetBefore).toMatchObject({ kind: 'monthly', amount: 30_000 });
    expect(month('2027-02')?.targetBefore).toMatchObject({ amount: 10_000 });
    expect(month('2027-03')?.targetBefore).toBeNull();
    expect(
      computeBudget({ input: budget({ targets: [] }), month: '2026-12' }).groups[0]?.categories[0],
    ).toMatchObject({
      target: null,
      targetSetHere: false,
    });
  });

  it('leaves out payments from before a schedule starts', () => {
    const later = [
      schedule('Insurance', { amount: -4000, anchorDate: '2027-02-20', categoryId: 'car' }),
      schedule('Class', {
        amount: -3000,
        anchorDate: '2026-11-22',
        query: 'date >= 2027-02-01',
        categoryId: 'fun',
      }),
    ];
    const { steps } = autoBudget({
      budget: budget({ targets: [] }),
      schedules: [schedules[0]!, ...later],
      paid: new Map(),
      today: '2026-12-15',
      maxPeriods: 4,
    });
    expect(
      steps.flatMap(({ reason }) =>
        reason.kind === 'payment' ? [[reason.name, reason.date]] : [],
      ),
    ).toEqual([
      ['Insurance', '2027-02-20'],
      ['Class', '2027-02-22'],
      ['Insurance', '2027-03-20'],
      ['Class', '2027-03-22'],
    ]);
  });

  it('funds a payment due the day before pay day out of the money there is now', () => {
    const eve = schedule('Eve', {
      frequency: 'once',
      amount: -7000,
      anchorDate: '2026-12-27',
      categoryId: 'fun',
    });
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
    const result = autoBudget({
      budget: budget(),
      schedules: [],
      paid: new Map(),
      today: '2026-12-15',
    });
    expect(result.periods).toEqual([{ start: '2026-12-15', end: '2026-12-31', month: '2026-12' }]);
    expect(result.assigned).toBe(13_000);
    expect(result.left).toBe(480_000 - 13_000);
  });

  it('does nothing without money to assign', () => {
    const overspent = budget({
      assignments: [{ month: '2026-12', categoryId: 'fun', amount: 900_000 }],
    });
    const result = autoBudget({ budget: overspent, schedules, paid, today: '2026-12-15' });
    expect(result).toEqual({
      assignments: [],
      steps: [],
      periods: [],
      freed: 0,
      available: 0,
      assigned: 0,
      left: -400_000,
    });
  });

  it('leaves a payment the category already has the money for', () => {
    const shop = schedule('Shop', {
      amount: -5000,
      anchorDate: '2026-12-20',
      frequency: 'once',
      categoryId: 'groceries',
    });
    const result = autoBudget({
      budget: budget(),
      schedules: [shop],
      paid: new Map(),
      today: '2026-12-15',
    });

    expect(result.steps.map((step) => step.reason.kind)).toEqual(['target', 'target']);
  });

  it('names the month a period spends most of its days in', () => {
    expect(periodMonth('2026-12-15', '2027-01-14')).toBe('2026-12');
    expect(periodMonth('2026-12-28', '2027-01-27')).toBe('2027-01');
    expect(periodMonth('2027-01-30', '2027-02-02')).toBe('2027-02');
  });
});

const given = (result: ReturnType<typeof autoBudget>) =>
  result.steps.map((step) => [step.categoryId, step.amount]);

describe('what a payment to come counts on', () => {
  const income = { date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID };
  it('isn’t the money that covered its category’s overspending', () => {
    const overspent = { date: '2026-12-05', amount: -100, categoryId: 'rent' };
    const rent = schedule('Rent', {
      amount: -300,
      anchorDate: '2026-12-20',
      frequency: 'once',
      categoryId: 'rent',
    });
    expect(
      given(
        run(
          { targets: [], assignments: [], transactions: [income, overspent] },
          { schedules: [rent] },
        ),
      ),
    ).toEqual([
      ['rent', 100],
      ['rent', 300],
    ]);
  });

  it('isn’t money that’s only expected to come back into its category', () => {
    const refund = schedule('Refund', {
      amount: 200,
      anchorDate: '2026-12-18',
      frequency: 'once',
      categoryId: 'rent',
    });
    const rent = schedule('Rent', {
      amount: -300,
      anchorDate: '2026-12-20',
      frequency: 'once',
      categoryId: 'rent',
    });
    expect(
      given(
        run(
          { targets: [], assignments: [], transactions: [income] },
          { schedules: [refund, rent] },
        ),
      ),
    ).toEqual([['rent', 300]]);
  });

  it('isn’t held back by money assigned ahead to a category that’s gone', () => {
    const rent = schedule('Rent', {
      amount: -100_000,
      anchorDate: '2026-12-20',
      frequency: 'once',
      categoryId: 'rent',
    });
    const ahead = { month: '2027-01', categoryId: 'deleted', amount: 40_000 };
    expect(
      given(
        run({ targets: [], assignments: [ahead], transactions: [income] }, { schedules: [rent] }),
      ),
    ).toEqual([['rent', 100_000]]);
  });
});

const freedFrom = (today: string, fields: Partial<RecurringTransaction>) =>
  run(
    {
      targets: [],
      assignments: [december('subs', 2500)],
      transactions: [{ date: '2026-12-01', amount: 2500, categoryId: INCOME_CATEGORY_ID }],
    },
    { today, schedules: [schedule('Bill', { amount: -1000, categoryId: 'subs', ...fields })] },
  ).freed;

describe('what auto budget leaves for payments that come round less than monthly', () => {
  it('is every one due by the end of next month', () => {
    expect(freedFrom('2026-12-05', { frequency: 'every 5 weeks', anchorDate: '2026-12-10' })).toBe(
      500,
    );
  });

  it('is only the next one when none are due by then', () => {
    expect(freedFrom('2026-12-31', { frequency: 'yearly', anchorDate: '2027-02-01' })).toBe(1500);
  });
});
