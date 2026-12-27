import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  type BudgetInput,
  type CategoryTarget,
  computeBudget,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
} from '#src/index.ts';
import { budget, schedule, schedules, target } from '#test/support/auto-budget.ts';
import { income, simpleBudget, simpleSchedule, today } from '#test/support/fixtures.ts';

const carSpending = { date: '2026-12-05', amount: -4000, categoryId: 'car' };

describe('autoBudget, around the start of the next month', () => {
  describe('targets due early next month, before the next pay day', () => {
    const pay = schedule('Salary', {
      amount: 300_000,
      anchorDate: '2026-12-16',
      frequency: 'every 4 weeks',
      isSalary: true,
      categoryId: INCOME_CATEGORY_ID,
    });
    const rent = schedule('Rent', {
      amount: -100_000,
      anchorDate: '2027-01-20',
      categoryId: 'rent',
    });

    const weekly = {
      ...target({ categoryId: 'fun', amount: 1000, month: '2027-01' }),
      kind: 'weekly' as const,
      dueDate: '2027-01-01',
      unit: 'week' as const,
    };
    const gives = (
      income: number,
      targets: BudgetInput['targets'] = [
        weekly,
        target({ categoryId: 'phone', amount: 3000, month: '2027-01' }),
      ],
    ) =>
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
      const { periods, assignments } = gives(10_000);
      expect(periods).toEqual([
        { start: '2026-12-16', end: '2027-01-12', month: '2026-12' },
        { start: '2027-01-13', end: '2027-02-09', month: '2027-01' },
      ]);

      expect(assignments).toEqual([
        { month: '2027-01', categoryId: 'fun', amount: 2000 },
        { month: '2027-01', categoryId: 'rent', amount: 8000 },
      ]);
    });

    it('come after the targets of the month the pay mostly covers', () => {
      expect(
        gives(4000, [weekly, target({ categoryId: 'phone', amount: 3000 })]).assignments,
      ).toEqual([
        { month: '2026-12', categoryId: 'phone', amount: 3000 },
        { month: '2027-01', categoryId: 'fun', amount: 1000 },
      ]);
    });

    it('aren’t funded twice once their month’s turn comes', () => {
      expect(gives(500_000).assignments).toEqual([
        { month: '2027-01', categoryId: 'fun', amount: 5000 },
        { month: '2027-01', categoryId: 'rent', amount: 100_000 },
        { month: '2027-01', categoryId: 'phone', amount: 3000 },

        { month: '2027-02', categoryId: 'fun', amount: 1000 },
      ]);
    });

    it('leave a longer target’s share for its month’s turn', () => {
      const yearly = {
        ...target({ categoryId: 'car', amount: 12_000, month: '2027-01' }),
        kind: 'yearly' as const,
        dueDate: '2027-01-05',
        unit: 'year' as const,
      };
      expect(gives(10_000, [yearly]).assignments).toEqual([
        { month: '2027-01', categoryId: 'rent', amount: 10_000 },
      ]);
    });
  });

  describe('a pay period that runs into the next month', () => {
    const today = '2026-12-27';
    const pay = schedule('Salary', {
      amount: 300_000,
      anchorDate: '2026-12-21',
      isSalary: true,
      categoryId: INCOME_CATEGORY_ID,
    });
    const income = { date: '2026-12-01', amount: 500_000, categoryId: INCOME_CATEGORY_ID };
    const gives = (overrides: Partial<BudgetInput>) =>
      autoBudget({
        budget: budget({ assignments: [], transactions: [income], ...overrides }),
        schedules: [pay],
        paid: new Map(),
        today,
        maxPeriods: 1,
      }).assignments.map((entry) => [entry.month, entry.categoryId, entry.amount]);

    it('counts what it gives this month for a longer target towards next month’s share', () => {
      const targets = [
        {
          ...target({ categoryId: 'car', amount: 12_000, month: '2026-12' }),
          kind: 'custom' as const,
          dueDate: '2027-01-11',
          repeat: false,
        },
      ];
      expect(gives({ targets })).toEqual([
        ['2026-12', 'car', 6000],
        ['2027-01', 'car', 6000],
      ]);
    });

    it('takes what it gives for a longer target due this month to be spent by the next', () => {
      const targets = [
        {
          ...target({ categoryId: 'car', amount: 12_000, month: '2026-12' }),
          kind: 'yearly' as const,
          dueDate: '2026-12-30',
          unit: 'year' as const,
        },
      ];
      expect(gives({ targets })).toEqual([
        ['2026-12', 'car', 12_000],
        ['2027-01', 'car', 1000],
      ]);
    });

    it('counts it for next month’s weekly refill, when nothing has been spent', () => {
      const targets = [
        {
          ...target({ categoryId: 'car', amount: 2500 }),
          kind: 'weekly' as const,
          dueDate: '2026-12-07',
          unit: 'week' as const,
        },
      ];

      expect(gives({ targets })).toEqual([['2026-12', 'car', 10_000]]);
    });

    it('doesn’t pay next month’s bills with what it gives this month', () => {
      const targets = [target({ categoryId: 'car', amount: 5000 })];
      const { assignments } = autoBudget({
        budget: budget({ assignments: [], transactions: [income], targets }),
        schedules: [pay],
        paid: new Map(),
        today,
        maxPeriods: 2,
      });
      expect(assignments.filter((entry) => entry.month === '2027-01')).toEqual([
        { month: '2027-01', categoryId: 'car', amount: 5000 },
      ]);
    });
  });

  it('takes a longer target’s money as spent once it’s due, less what this month’s spending and payments already took', () => {
    const run = (transactions: BudgetInput['transactions'], bills: RecurringTransaction[]) =>
      autoBudget({
        budget: budget({
          targets: [
            {
              ...target({ categoryId: 'car', amount: 12_000, month: '2026-12' }),
              mode: 'add',
              kind: 'yearly',
              dueDate: '2026-12-20',
              unit: 'year',
            },
          ],

          assignments: [
            { month: '2026-11', categoryId: 'car', amount: 3000 },
            { month: '2026-12', categoryId: 'car', amount: 12_000 },
          ],
          transactions: [
            { date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID },
            ...transactions,
          ],
        }),
        schedules: [
          schedules[0]!,
          ...bills,
          schedule('MOT', {
            frequency: 'once',
            amount: -5000,
            anchorDate: '2027-01-10',
            categoryId: 'car',
          }),
        ],
        paid: new Map(),
        today: '2026-12-15',
        maxPeriods: 2,
      }).assignments.filter((entry) => entry.categoryId === 'car');

    const january = [{ month: '2027-01', categoryId: 'car', amount: 2000 }];
    expect(run([], [])).toEqual(january);
    expect(run([carSpending], [])).toEqual(january);
    const service = schedule('Service', {
      frequency: 'once',
      amount: -3000,
      anchorDate: '2026-12-18',
      categoryId: 'car',
    });
    expect(run([carSpending], [service])).toEqual(january);
  });

  it('doesn’t take this month’s spending off a longer target due in a later month', () => {
    const result = autoBudget({
      budget: budget({
        targets: [
          {
            ...target({ categoryId: 'car', amount: 12_000, month: '2026-12' }),
            mode: 'add',
            kind: 'yearly',
            dueDate: '2027-01-20',
            unit: 'year',
          },
        ],

        assignments: [
          { month: '2026-11', categoryId: 'car', amount: 4000 },
          { month: '2026-12', categoryId: 'car', amount: 12_000 },
        ],
        transactions: [
          { date: '2026-12-01', amount: 100_000, categoryId: INCOME_CATEGORY_ID },
          { date: '2026-12-05', amount: -4000, categoryId: 'car' },
        ],
      }),
      schedules: [
        schedules[0]!,
        schedule('MOT', {
          frequency: 'once',
          amount: -5000,
          anchorDate: '2027-02-10',
          categoryId: 'car',
        }),
      ],
      paid: new Map(),
      today: '2026-12-15',
      maxPeriods: 3,
    });
    expect(result.assignments).toEqual([{ month: '2027-02', categoryId: 'car', amount: 5000 }]);
  });
});

describe('money taken out of a month still to come', () => {
  const salary = schedule('Salary', {
    amount: 300_000,
    anchorDate: '2027-01-22',
    isSalary: true,
    categoryId: INCOME_CATEGORY_ID,
  });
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
    const after = {
      ...input.budget,
      assignments: [...input.budget.assignments, ...result.assignments],
    };
    const at = (month: string) => computeBudget({ input: after, month, current: '2026-12' });
    const again = autoBudget({ ...input, budget: after });
    return { result, at, again };
  };

  it('is shared out too, so nothing is left in Ready to Assign', () => {
    const { result, at, again } = run({
      targets: [
        target({ categoryId: 'phone', amount: 3000 }),
        target({ categoryId: 'groceries', amount: 30_000 }),
      ],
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
    const { result, at } = run({
      assignments: [{ month: '2027-01', categoryId: 'fun', amount: -500 }],
    });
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
    const water = schedule('Water', {
      amount: -90_000,
      anchorDate: '2027-02-10',
      categoryId: 'subs',
    });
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
      {
        month: '2027-02',
        categoryId: 'car',
        amount: 34_167,
        reason: { kind: 'target', goal: 0, had: -34_167 },
      },
      {
        month: '2027-02',
        categoryId: 'subs',
        amount: 90_000 - 34_167,
        reason: { kind: 'payment' },
      },
    ]);
    const after = {
      ...input.budget,
      assignments: [...input.budget.assignments, ...result.assignments],
    };
    const car = computeBudget({
      input: after,
      month: '2027-02',
      current: '2026-12',
    }).groups[0]!.categories.find(({ id }) => id === 'car');

    expect(car).toMatchObject({
      assigned: 0,
      available: 34_167,
      targetLikely: 34_167,
      targetFunded: 0,
    });
    expect(result.left).toBe(0);
  });

  it('gives a snoozed target back only what was taken out', () => {
    const { result } = run({
      targets: [target({ categoryId: 'phone', amount: 3000 })],
      snoozes: [{ categoryId: 'phone', month: '2027-01' }],
      assignments: [{ month: '2027-01', categoryId: 'phone', amount: -2000 }],
    });
    expect(
      result.steps.filter(({ month, categoryId }) => month === '2027-01' && categoryId === 'phone'),
    ).toMatchObject([
      { amount: 2000, reason: { kind: 'target', goal: 0, had: -2000, snoozed: true } },
    ]);
  });

  it('only tops up a category without a target as its payments need, while it still has something', () => {
    const gym = schedule('Gym', {
      frequency: 'once',
      amount: -3000,
      anchorDate: '2027-01-10',
      categoryId: 'fun',
    });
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
      {
        month: '2027-01',
        categoryId: 'fun',
        amount: 2000,
        reason: { kind: 'payment', cost: 3000, had: 1000 },
      },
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
    expect(
      result.assignments.reduce(
        (total, { month, amount }) => total + (month > '2026-12' ? amount : 0),
        0,
      ),
    ).toBe(4000);
    expect(at('2026-12').readyToAssign).toBe(0);
  });
});

const rent = schedule('Rent', { amount: -10_000, anchorDate: '2027-01-10', categoryId: 'rent' });

const bill = ({ id, amount, query = '' }: { id: string; amount: number; query?: string }) =>
  schedule(id, { amount, anchorDate: '2026-12-27', query, categoryId: 'rent' });

const gives = (input: BudgetInput, bills = [rent]) =>
  autoBudget({
    budget: input,
    schedules: [schedules[0]!, ...bills],
    paid: new Map(),
    today: '2026-12-15',
    maxPeriods: 3,
  })
    .assignments.filter((entry) => entry.categoryId === 'rent')
    .map((entry) => [entry.month, entry.amount]);

describe('autoBudget, with money left over', () => {
  describe('money left over from this month, for the next', () => {
    const dec = '2026-12';
    const jan = '2027-01';
    const feb = '2027-02';
    const setup = (overrides: Partial<BudgetInput>) =>
      budget({
        targets: [],
        assignments: [{ month: dec, categoryId: 'rent', amount: 10_000 }],
        ...overrides,
      });
    const income = { date: '2026-12-01', amount: 500_000, categoryId: INCOME_CATEGORY_ID };
    const spent = { date: '2026-12-05', amount: -1000, categoryId: 'rent' };
    const refill = [target({ categoryId: 'rent', amount: 10_000 })];
    const weekly = [
      {
        ...target({ categoryId: 'rent', amount: 2500 }),
        kind: 'weekly' as const,
        dueDate: '2026-12-07',
        unit: 'week' as const,
      },
    ];
    const add = [{ ...target({ categoryId: 'rent', amount: 10_000 }), mode: 'add' as const }];
    const line = (input: BudgetInput, month: string) =>
      computeBudget({ input, month, current: dec }).groups[0]!.categories.find(
        (found) => found.id === 'rent',
      )!;

    it('doesn’t count for a monthly refill, even with nothing spent from it', () => {
      const input = setup({ targets: refill, transactions: [income] });
      expect(line(input, dec)).toMatchObject({
        available: 10_000,
        targetFunded: 10_000,
        leftoverNotCounted: 0,
      });
      for (const month of [jan, feb]) {
        expect(line(input, month)).toMatchObject({
          target: 10_000,
          targetFunded: 0,
          leftoverNotCounted: 10_000,
        });
      }
      for (const bills of [[], [rent]]) {
        expect(gives(input, bills)).toEqual([
          [jan, 10_000],
          [feb, 10_000],
        ]);
      }
    });

    it('counts for a monthly refill once the month comes, and auto budget takes back what’s too much', () => {
      const assignments = [dec, jan].map((month) => ({
        month,
        categoryId: 'rent',
        amount: 10_000,
      }));
      const input = setup({ targets: refill, transactions: [income], assignments });
      expect(line(input, jan)).toMatchObject({
        available: 20_000,
        targetFunded: 10_000,
        leftoverNotCounted: 10_000,
      });
      expect(
        computeBudget({ input, month: jan }).groups[0]!.categories.find(
          (found) => found.id === 'rent',
        ),
      ).toMatchObject({
        available: 20_000,
        targetFunded: 20_000,
        leftoverNotCounted: 0,
      });
      const { steps, freed } = autoBudget({
        budget: input,
        schedules: [],
        paid: new Map(),
        today: '2027-01-01',
      });
      expect(freed).toBe(10_000);
      expect(steps[0]).toMatchObject({
        month: jan,
        categoryId: 'rent',
        amount: -10_000,
        reason: { kind: 'overfunded', goal: 10_000, had: 20_000 },
      });
    });

    it('counts for a weekly refill nothing has been spent from, for that one month', () => {
      const input = setup({ targets: weekly, transactions: [income] });
      expect(line(input, jan)).toMatchObject({
        target: 10_000,
        targetFunded: 10_000,
        leftoverNotCounted: 0,
      });
      expect(line(input, feb)).toMatchObject({
        target: 10_000,
        targetFunded: 0,
        leftoverNotCounted: 10_000,
      });
      expect(gives(input, [])).toEqual([[feb, 10_000]]);
    });

    it('doesn’t count for a weekly refill that’s been spent from, even with enough left', () => {
      const input = setup({
        targets: weekly,
        transactions: [income, spent],
        assignments: [{ month: '2026-11', categoryId: 'rent', amount: 11_000 }],
      });
      expect(line(input, dec)).toMatchObject({
        available: 10_000,
        targetFunded: 11_000,
        leftoverNotCounted: 0,
      });
      expect(line(input, jan)).toMatchObject({
        available: 10_000,
        targetFunded: 0,
        leftoverNotCounted: 10_000,
      });
      expect(gives(input, [])).toContainEqual([jan, 10_000]);
    });

    it('doesn’t count towards bills in a category whose target sets more aside', () => {
      const input = setup({ targets: add, transactions: [income] });
      expect(line(input, jan)).toMatchObject({
        available: 10_000,
        targetFunded: 0,
        leftoverNotCounted: 10_000,
      });
      expect(gives(input)).toEqual([
        [jan, 10_000],
        [feb, 10_000],
      ]);
    });

    it('without a target, tops the category up to what its bills need, counting what this month’s don’t', () => {
      const holding = (amount: number, more: Partial<BudgetInput> = {}) =>
        setup({
          assignments: [{ month: dec, categoryId: 'rent', amount }],
          transactions: [income],
          ...more,
        });
      expect(line(holding(10_000), jan)).toMatchObject({
        available: 10_000,
        leftoverNotCounted: 0,
      });

      expect(gives(holding(10_000))).toEqual([[feb, 10_000]]);
      expect(gives(holding(4000))).toEqual([
        [jan, 6000],
        [feb, 10_000],
      ]);

      const tv = [
        bill({ id: 'Disney', amount: -1599 }),
        bill({ id: 'Now TV', amount: -999, query: 'date <= 2026-12-14' }),
      ];
      const months = [
        [jan, 600],
        [feb, 1599],
      ];
      expect(gives(holding(2598), tv)).toEqual(months);

      const assignments = [[dec, 2598] as const, ...(months as [string, number][])].map(
        ([month, amount]) => ({
          month,
          categoryId: 'rent',
          amount,
        }),
      );
      expect(gives(holding(0, { assignments }), tv)).toEqual([]);

      expect(gives(holding(50_000), tv)).toEqual([
        [dec, -46_802],
        [feb, 1599],
      ]);
    });

    it('keeps what a late bill needs out of what counts for the next month', () => {
      const late = schedule('Late', {
        frequency: 'once',
        amount: -4000,
        anchorDate: '2026-12-05',
        categoryId: 'rent',
      });
      const january = schedule('January', {
        frequency: 'once',
        amount: -10_000,
        anchorDate: '2027-01-10',
        categoryId: 'rent',
      });
      const input = setup({ transactions: [income] });
      expect(gives(input, [late, january])).toEqual([[jan, 4000]]);
      const paid = new Map([['Late', ['2026-12-05']]]);
      const { assignments } = autoBudget({
        budget: input,
        schedules: [schedules[0]!, late, january],
        paid,
        today: '2026-12-15',
      });
      expect(assignments).toEqual([]);
    });

    it('counts what was there before a longer target starts', () => {
      const targets = [
        {
          ...target({ categoryId: 'rent', amount: 20_000, month: jan }),
          kind: 'yearly' as const,
          dueDate: '2027-01-10',
          unit: 'year' as const,
        },
      ];
      const input = setup({ targets, transactions: [income] });
      expect(line(input, jan)).toMatchObject({
        target: 10_000,
        targetFunded: 0,
        leftoverNotCounted: 0,
      });
      expect(gives(input, [])).toContainEqual([jan, 10_000]);
    });

    it('counts for a longer target, which is saved up on purpose', () => {
      const targets = [
        {
          ...target({ categoryId: 'rent', amount: 20_000, month: dec }),
          mode: 'add' as const,
          kind: 'yearly' as const,
          dueDate: '2027-01-10',
          unit: 'year' as const,
        },
      ];
      const input = setup({ targets, transactions: [income] });
      expect(line(input, jan)).toMatchObject({
        target: 10_000,
        targetFunded: 0,
        leftoverNotCounted: 0,
      });

      expect(
        gives(input, [
          schedule('Rent', {
            frequency: 'yearly',
            amount: -20_000,
            anchorDate: '2027-01-10',
            categoryId: 'rent',
          }),
        ]),
      ).toContainEqual([jan, 10_000]);
    });
  });
});

const plan = ({
  input,
  schedules,
  on,
}: {
  input: BudgetInput;
  schedules: RecurringTransaction[];
  on: string;
}) => autoBudget({ budget: input, schedules, paid: new Map(), today: on });

const pay = (anchorDate: string) =>
  simpleSchedule('Pay', {
    isSalary: true,
    amount: 100_000,
    anchorDate,
    categoryId: INCOME_CATEGORY_ID,
  });

describe('auto budget, a day or a penny either way', () => {
  it('counts a share given once the next month is under way as already there for the next share', () => {
    const targets: CategoryTarget[] = [
      {
        categoryId: 'fun',
        month: '2026-11',
        amount: 12_000,
        kind: 'custom',
        mode: 'refill',
        dueDate: '2027-06-10',
        repeat: false,
      },
    ];
    const input = simpleBudget({
      targets,
      assignments: [{ month: '2026-11', categoryId: 'fun', amount: 1000 }],
      transactions: [income(101_000, '2026-11-01')],
    });

    const given = plan({ input, schedules: [pay('2027-01-05')], on: '2026-12-02' }).assignments;
    expect(given.slice(0, 2)).toEqual([
      { month: '2026-12', categoryId: 'fun', amount: 1572 },
      { month: '2027-01', categoryId: 'fun', amount: 1572 },
    ]);
  });

  it('funds next month’s targets up to the day before the next pay day, and says what each is for', () => {
    const targets: CategoryTarget[] = [
      {
        categoryId: 'fun',
        month: '2026-12',
        amount: 1000,
        kind: 'weekly',
        mode: 'add',
        dueDate: '2026-12-17',
        unit: 'week',
      },
    ];
    const input = simpleBudget({ targets, transactions: [income(4000)] });
    const dates = (next: string) =>
      plan({ input, schedules: [pay(next)], on: today }).steps.map(({ reason, amount }) =>
        reason.kind === 'target' ? [reason.date, reason.goal, amount] : [],
      );

    expect(dates('2027-01-08').map(([date]) => date)).toEqual([
      '2026-12-03',
      '2026-12-10',
      '2026-12-17',
      '2026-12-24',
    ]);
    const funded = plan({
      input: { ...input, transactions: [income(6000)] },
      schedules: [pay('2027-01-08')],
      on: today,
    }).steps;
    expect(
      funded.map(({ reason }) =>
        reason.kind === 'target' ? [reason.date, reason.goal, reason.had] : [],
      ),
    ).toEqual([
      ['2026-12-03', 1000, 0],
      ['2026-12-10', 2000, 1000],
      ['2026-12-17', 3000, 2000],
      ['2026-12-24', 4000, 3000],
      ['2026-12-31', 5000, 4000],
      ['2027-01-07', 1000, 0],
    ]);
  });
});
