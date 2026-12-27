import { describe, expect, it } from 'vitest';
import {
  type BudgetInput,
  forecast,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
} from '#src/index.ts';
import { schedule, setup, yearly } from '#test/support/forecast.ts';

const paying = (
  bill: Partial<RecurringTransaction>,
  fields: { today?: string; assigned?: Record<string, number>; months?: number } = {},
) => {
  const assigned = fields.assigned ?? { 'car 2026-11': 55_000, 'car 2026-12': 5000 };
  const total = Object.values(assigned).reduce((sum, amount) => sum + amount, 0);
  return forecast({
    today: fields.today ?? '2026-12-10',
    months: fields.months ?? 0,
    opening: 100_000,
    recurring: [
      schedule({
        id: 'Bill',
        categoryId: 'car',
        frequency: 'yearly',
        amount: -60_000,
        anchorDate: '2026-12-15',
        ...bill,
      }),
    ],
    matches: [],
    budget: setup({
      categories: ['car'],
      targets: [yearly({ categoryId: 'car', amount: 60_000, dueDate: '2026-12-20' })],
      assigned,
      income: total,
    }),
  });
};

const example = (fields: Partial<Parameters<typeof forecast>[0]> & { toAssign?: number } = {}) => {
  type Target = BudgetInput['targets'][number];
  const { toAssign = 100_000, ...rest } = fields;
  const target = (categoryId: string, more: Partial<Target>): Target => ({
    categoryId,
    month: '2026-12',
    amount: 0,
    mode: 'add',
    ...more,
  });
  return forecast({
    today: '2026-12-15',
    months: 0,
    opening: 100_000,
    recurring: [
      schedule({ id: 'y', categoryId: 'y', amount: -1000, anchorDate: '2026-12-18' }),
      schedule({
        id: 'Pay',
        isSalary: true,
        amount: 200_000,
        anchorDate: '2026-12-29',
        categoryId: INCOME_CATEGORY_ID,
      }),
    ],
    matches: [],
    budget: setup({
      categories: ['x', 'y', 'z', 'f'],
      income: toAssign,
      targets: [
        target('x', { amount: 2000, kind: 'weekly', dueDate: '2026-12-16', unit: 'week' }),
        target('z', { amount: 4000, kind: 'monthly', dueDate: '2026-12-25', unit: 'month' }),
        target('f', { amount: 23_300, kind: 'custom', dueDate: '2027-09-26', repeat: false }),
      ],
    }),
    ...rest,
  });
};

const weekly = (categoryId: string, amount: number) =>
  ({
    categoryId,
    month: '2027-01',
    amount,
    kind: 'weekly',
    dueDate: '2027-01-02',
    unit: 'week',
    mode: 'refill',
  }) as const;

const ledger = (result: ReturnType<typeof forecast>) =>
  result.events.map((event) => [event.date, event.name, event.amount, event.balance]);

const lines = (result: ReturnType<typeof forecast>) =>
  result.events.map((event) => [
    event.date,
    event.name,
    event.amount,
    event.fromSetAside,
    event.balance,
  ]);

describe('forecast, playing the budget forward', () => {
  it('shares out last month’s leftovers on the 1st, before the next pay day', () => {
    const { events, funding } = forecast({
      today: '2026-12-26',
      months: 1,
      opening: 25_000,
      recurring: [
        schedule({
          id: 'Pay',
          isSalary: true,
          amount: 100_000,
          anchorDate: '2027-01-22',
          categoryId: INCOME_CATEGORY_ID,
        }),
      ],
      matches: [],
      budget: setup({
        categories: ['food', 'hobbies'],
        targets: [weekly('food', 3000), weekly('hobbies', 1500)],
        assigned: { 'food 2026-12': 5000, 'food 2027-01': 15_000, 'hobbies 2027-01': 5000 },
        income: 25_000,
      }),
    });
    const hobbies = events
      .filter((event) => event.name === 'hobbies')
      .map(({ date, funded, short }) => [date, funded, short]);
    expect(hobbies).toEqual(
      ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30'].map((date) => [
        date,
        1500,
        0,
      ]),
    );
    expect(funding.gaps.filter((gap) => gap.date < '2027-02')).toEqual([]);
  });

  it('doesn’t set money aside again for a payment already made', () => {
    const rent = schedule({
      id: 'Rent',
      categoryId: 'rent',
      amount: -10_000,
      anchorDate: '2026-12-17',
    });
    const events = (matches: Parameters<typeof forecast>[0]['matches']) =>
      forecast({
        today: '2026-12-17',
        months: 0,
        opening: 10_000,
        recurring: [rent],
        matches,

        budget: setup({
          categories: ['rent', 'food'],
          targets: [{ categoryId: 'food', month: '2026-12', amount: 10_000 }],
          income: 10_000,
        }),
      }).events.map((event) => [event.name, event.amount]);
    expect(events([{ recurringId: 'Rent', date: '2026-12-16' }])).toEqual([['food', -10_000]]);
    expect(events([])).toEqual([
      ['Rent', -10_000],
      ['food', 0],
    ]);
  });

  it('shares out money due in that has no category, as income', () => {
    const { events } = forecast({
      today: '2026-12-17',
      months: 0,
      opening: 0,
      recurring: [
        schedule({ id: 'Refund', amount: 8000, anchorDate: '2026-12-20', frequency: 'once' }),
      ],
      matches: [],
      budget: setup({
        categories: ['food'],
        targets: [{ categoryId: 'food', month: '2026-12', amount: 8000 }],
      }),
    });
    expect(events.map((event) => [event.name, event.funded, event.balance])).toEqual([
      ['Refund', null, 8000],
      ['food', 8000, 0],
    ]);
  });

  it('leaves out a target paid with what was saved for it, even with too little on hand', () => {
    const result = forecast({
      today: '2026-12-17',
      months: 0,

      opening: 35_000,
      recurring: [],
      matches: [],
      budget: setup({
        categories: ['mot', 'house'],
        targets: [
          yearly({ categoryId: 'mot', amount: 10_000, dueDate: '2026-12-22' }),
          yearly({ categoryId: 'house', amount: 30_000, dueDate: '2027-01-20' }),
        ],
        assigned: { 'mot 2026-11': 10_000, 'house 2026-11': 30_000 },
        income: 40_000,
      }),
    });
    expect(result.events).toEqual([]);
    expect(result.days.at(-1)).toEqual({ date: '2026-12-31', balance: -5000, setAside: 30_000 });
    expect(result.firstShortDay).toBe('2026-12-17');
    expect(result.shortPayments).toEqual([]);
  });

  it('leaves what was set aside then out of the days already gone, a month at a time', () => {
    const result = forecast({
      today: '2026-12-17',
      months: 0,
      opening: 50_000,
      recurring: [],
      matches: [],
      recent: [],
      budget: setup({
        categories: ['house'],
        targets: [yearly({ categoryId: 'house', amount: 100_000, dueDate: '2027-08-20' })],
        assigned: { 'house 2026-11': 10_000, 'house 2026-12': 5000 },
        income: 15_000,
      }),
    });

    expect(result.months[0]).toMatchObject({
      lowest: { date: '2026-12-20', balance: 35_000, setAside: 15_000 },
      growth: -5000,
    });
  });

  describe('as a ledger', () => {
    it('lists each target, payment and share put away, with what’s left on hand', () => {
      expect(ledger(example())).toEqual([
        ['2026-12-16', 'x', -2000, 98_000],
        ['2026-12-18', 'y', -1000, 97_000],
        ['2026-12-23', 'x', -2000, 95_000],
        ['2026-12-25', 'z', -4000, 91_000],
        ['2026-12-26', 'f', -2330, 88_670],
        ['2026-12-29', 'Pay', 200_000, 288_670],
        ['2026-12-30', 'x', -2000, 286_670],
      ]);
    });

    it('lists what isn’t funded as nothing, and a share funded late when there’s money for it', () => {
      expect(ledger(example({ toAssign: 5000 }))).toEqual([
        ['2026-12-16', 'x', -2000, 98_000],
        ['2026-12-18', 'y', -1000, 97_000],
        ['2026-12-23', 'x', -2000, 95_000],
        ['2026-12-25', 'z', 0, 95_000],
        ['2026-12-26', 'f', 0, 95_000],
        ['2026-12-29', 'Pay', 200_000, 295_000],
        ['2026-12-29', 'f', -2330, 292_670],
        ['2026-12-30', 'x', -2000, 290_670],
      ]);

      expect(example({ toAssign: 5000 }).months[0]?.unfunded).toBe(4000);
    });

    it('puts away every share, but never lists the £233', () => {
      const year = example({ months: 12 });
      const shares = year.events.filter((event) => event.name === 'f');
      expect(shares.map((event) => [event.date.slice(5), event.amount])).toEqual(
        ['12', '01', '02', '03', '04', '05', '06', '07', '08', '09'].map((month) => [
          `${month}-26`,
          -2330,
        ]),
      );
      expect(year.days.find((day) => day.date === '2027-09-25')?.setAside).toBe(20_970);
      expect(year.days.find((day) => day.date === '2027-09-26')?.setAside).toBe(0);
    });

    it('can start later, from what’s on hand by then', () => {
      const whole = example({ months: 3 });
      const later = example({ between: { from: '2027-01-10', to: '2027-02-20' } });
      const before = whole.days.find(
        (day) => day.date === '2027-01-09',
      ) as (typeof whole.days)[number];
      expect([later.from, later.to]).toEqual(['2027-01-10', '2027-02-20']);
      expect(later.opening).toBe(before.balance + before.setAside);
      expect(later.setAside).toBe(2330);
      expect(later.months[0]?.opening).toBe(before.balance);
      expect(later.events).toEqual(
        whole.events.filter((event) => event.date >= '2027-01-10' && event.date <= '2027-02-20'),
      );
      expect(later.months.map((month) => month.month)).toEqual(['2027-01', '2027-02']);

      expect(later.months.map((month) => month.growth)).toEqual([whole.months[1]?.growth, null]);

      expect(example({ between: { from: '2026-11-01', to: '2026-12-20' } })).toMatchObject({
        from: '2026-12-15',
        to: '2026-12-20',
      });
      expect(example({ between: { from: '2026-11-01', to: '2026-11-20' } })).toMatchObject({
        from: '2026-12-15',
        to: '2026-12-15',
      });
    });
  });

  describe('paying a schedule from a category with a longer target', () => {
    it('takes only what hadn’t been put away yet', () => {
      const result = paying({});
      expect([result.opening, result.setAside]).toEqual([100_000, 55_000]);
      expect(lines(result)).toEqual([['2026-12-15', 'Bill', -5000, 55_000, 40_000]]);

      expect(lines(paying({ anchorDate: '2026-12-28' }))).toEqual([
        ['2026-12-28', 'Bill', -5000, 55_000, 40_000],
      ]);
      expect(paying({ anchorDate: '2026-12-28' }, { today: '2026-12-22' }).setAside).toBe(55_000);
    });

    it('isn’t listed when all of it had been put away', () => {
      const result = paying({}, { assigned: { 'car 2026-11': 60_000 } });
      expect(lines(result)).toEqual([]);
      expect(result.days.at(-1)).toEqual({ date: '2026-12-31', balance: 40_000, setAside: 0 });
    });

    it('lists smaller bills in full, and puts away only the rest of the month’s share', () => {
      const result = paying({ frequency: 'monthly', amount: -2000, anchorDate: '2026-12-28' });
      expect(lines(result)).toEqual([
        ['2026-12-20', 'car', -3000, 0, 42_000],
        ['2026-12-28', 'Bill', -2000, 0, 40_000],
      ]);
    });
  });

  it('puts money back on hand when auto budget takes back what a longer target has too much of', () => {
    const result = forecast({
      today: '2026-12-10',
      months: 0,
      opening: 100_000,
      recurring: [],
      matches: [],
      budget: setup({
        categories: ['car'],
        targets: [yearly({ categoryId: 'car', amount: 60_000, dueDate: '2027-02-20' })],
        assigned: { 'car 2026-11': 70_000 },
        income: 70_000,
      }),
    });
    expect(result.setAside).toBe(70_000);
    expect(result.events).toMatchObject([
      {
        date: '2026-12-10',
        name: 'car',
        kind: 'saving',
        amount: 10_000,
        late: false,
        balance: 40_000,
      },
    ]);
    expect(result.months[0]).toMatchObject({ income: 0, bills: 10_000 });
  });

  it('treats a hidden category like any other', () => {
    const base = setup({
      categories: ['car', 'food', 'spare'],
      targets: [
        yearly({ categoryId: 'car', amount: 60_000, dueDate: '2027-02-20' }),
        {
          ...yearly({ categoryId: 'food', amount: 10_000, dueDate: '2026-12-28' }),
          kind: 'monthly',
          unit: 'month',
        },
      ],
      assigned: { 'car 2026-11': 20_000, 'car 2026-12': 5000, 'spare 2026-12': 3000 },
      income: 28_000,
    });
    const play = (isHidden: boolean) =>
      forecast({
        today: '2026-12-10',
        opening: 100_000,
        recurring: [
          schedule({
            id: 'Pay',
            amount: 90_000,
            anchorDate: '2026-12-22',
            categoryId: INCOME_CATEGORY_ID,
          }),
        ],
        matches: [],
        budget: {
          ...base,
          categories: base.categories.map((each) => ({ ...each, hidden: isHidden })),
        },
      });
    const result = play(true);
    expect(result.events.map((event) => event.name)).toEqual(
      expect.arrayContaining(['car', 'food', 'Pay']),
    );
    expect(result).toEqual(play(false));
  });
});

const datesOf = (refund: Partial<RecurringTransaction>) =>
  forecast({
    today: '2026-12-17',
    months: 1,
    opening: 100_000,
    recurring: [
      schedule({ id: 'Refund', categoryId: 'food', anchorDate: '2026-12-28', ...refund }),
    ],
    matches: [],
    budget: setup({
      categories: ['food'],
      targets: [{ categoryId: 'food', month: '2026-12', amount: 5000 }],
      income: 100_000,
    }),
  })
    .events.filter((event) => event.kind === 'target')
    .map((event) => event.date);

const setAsideOn = (today: string) => paying({ categoryId: null, amount: -1 }, { today }).setAside;

describe('forecast, with more than one thing going on in a category', () => {
  it('still expects a target to be spent when money is only due into its category', () => {
    expect(datesOf({ amount: 2000 })).toEqual(['2026-12-31', '2027-01-31']);
    expect(datesOf({ amount: null })).toEqual(['2026-12-31', '2027-01-31']);
    expect(datesOf({ amount: -2000 })).toEqual([]);
  });

  it('makes up each category’s own missed share when money comes in', () => {
    const result = forecast({
      today: '2026-12-10',
      months: 0,
      opening: 0,
      recurring: [
        schedule({
          id: 'Pay',
          isSalary: true,
          amount: 50_000,
          anchorDate: '2026-12-25',
          categoryId: INCOME_CATEGORY_ID,
        }),
      ],
      matches: [],
      budget: setup({
        categories: ['car', 'house'],
        targets: [
          yearly({ categoryId: 'car', amount: 2000, dueDate: '2027-01-15' }),
          yearly({ categoryId: 'house', amount: 6000, dueDate: '2027-01-20' }),
        ],
      }),
    });
    const missed = result.events.filter(
      (event) => event.kind === 'saving' && event.madeUp !== null,
    );
    expect(missed.map(({ date, name, short, madeUp }) => [date, name, short, madeUp])).toEqual([
      ['2026-12-15', 'car', 0, { amount: 1000, by: '2026-12-25' }],
      ['2026-12-20', 'house', 0, { amount: 3000, by: '2026-12-25' }],
    ]);
  });

  it('takes no more than was put away when a target is spent', () => {
    const result = paying({ categoryId: null, amount: -1 }, { assigned: { 'car 2026-11': 100 } });
    expect(result.setAside).toBe(100);
    expect(result.days.at(-1)?.setAside).toBe(0);
  });

  it('ages a payment by the money on hand for it, not by older money put away', () => {
    const { events } = paying({ amount: -2000 });
    expect(events.find((event) => event.name === 'Bill')).toMatchObject({
      amount: -2000,
      fromSetAside: 0,
      age: 14,
    });
  });

  it('counts this month’s share as put away only once its day has passed', () => {
    expect([setAsideOn('2026-12-19'), setAsideOn('2026-12-20'), setAsideOn('2026-12-21')]).toEqual([
      55_000, 55_000, 60_000,
    ]);
  });

  it('never has less than nothing set aside for a category that was overspent', () => {
    const result = forecast({
      today: '2026-12-10',
      months: 0,
      opening: 10_000,
      recurring: [],
      matches: [],
      recent: [],
      budget: setup({
        categories: ['car'],
        targets: [yearly({ categoryId: 'car', amount: 60_000, dueDate: '2027-08-20' })],
        transactions: [{ date: '2026-11-20', amount: -500, categoryId: 'car' }],
      }),
    });
    expect(result.setAside).toBe(0);
    expect(result.months[0]?.growth).toBe(0);
  });
});
