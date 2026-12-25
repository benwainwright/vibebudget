import { describe, expect, it } from 'vitest';
import { forecast, INCOME_CATEGORY_ID, type BudgetInput, type Category, type RecurringTransaction } from '../index.ts';

const schedule = (fields: Partial<RecurringTransaction> & { id: string }): RecurringTransaction => ({
  name: fields.id,
  nextDate: null,
  frequency: 'monthly',
  categoryId: null,
  query: '',
  sortOrder: 0,
  amount: null,
  anchorDate: null,
  isSalary: false,
  ...fields,
});
const category = (id: string, sortOrder: number, hidden = false): Category => ({
  id,
  groupId: 'g1',
  name: id,
  sortOrder,
  hidden,
  potId: null,
});

const recurring = [
  schedule({ id: 'Pay', isSalary: true, amount: 300000, anchorDate: '2026-11-25', categoryId: INCOME_CATEGORY_ID }),
  schedule({ id: 'Rent', categoryId: 'rent', amount: -150000, anchorDate: '2026-12-01' }),
  schedule({ id: 'Gym', categoryId: 'gym', amount: -3000, anchorDate: '2026-12-10' }),
  schedule({ id: 'Netflix', amount: -1000, anchorDate: '2026-12-28' }),
  schedule({ id: 'Vague', amount: null, anchorDate: '2026-12-20' }),
];
const matches = [
  { recurringId: 'Pay', date: '2026-11-25' },
  { recurringId: 'Rent', date: '2026-12-01' },
  { recurringId: null, date: '2026-12-02' },
];
const budget: BudgetInput = {
  groups: [{ id: 'g1', name: 'Everything', sortOrder: 1, potId: null }],
  categories: [
    category('rent', 1),
    category('gym', 2),
    category('food', 3),
    category('car', 4),
    category('old', 5, true),
    category('gone', 6),
  ],
  targets: [
    { categoryId: 'food', month: '2026-12', amount: 5000, kind: 'weekly', dueDate: '2026-12-19', unit: 'week', mode: 'add' },
    { categoryId: 'car', month: '2026-12', amount: 400000, kind: 'yearly', dueDate: '2027-01-15', unit: 'year', mode: 'add' },
    // A category with schedules spends those instead; ended targets spend nothing.
    { categoryId: 'gym', month: '2026-12', amount: 9900 },
    { categoryId: 'gone', month: '2026-11', amount: 9900 },
    { categoryId: 'gone', month: '2026-12', amount: null },
  ],
  assignments: [{ month: '2026-12', categoryId: 'food', amount: 5000 }],
  transactions: [{ date: '2026-12-01', amount: 20000, categoryId: INCOME_CATEGORY_ID }],
};
const run = (fields: Partial<Parameters<typeof forecast>[0]> = {}) =>
  forecast({ today: '2026-12-17', months: 1, opening: 20000, recurring, matches, budget, ...fields });

describe('forecast', () => {
  const funded = run();

  it('runs to the end of the month after next, a day at a time', () => {
    expect(funded.from).toBe('2026-12-17');
    expect(funded.to).toBe('2027-01-31');
    expect(funded.days).toHaveLength(46);
  });

  it('shares out each income with auto budget, and spends what that funds of each target when it’s due', () => {
    expect(
      funded.events.map((event) => [
        event.date,
        event.name,
        event.amount,
        event.kind,
        event.late,
        event.target,
        event.funded,
        event.balance,
      ]),
    ).toEqual([
      // Late, so expected today.
      ['2026-12-17', 'Gym', -3000, 'scheduled', true, null, null, 17000],
      // Ready to Assign was shared out today, which funds food's weeks this month.
      ['2026-12-19', 'food', -5000, 'target', false, -5000, 5000, 12000],
      ['2026-12-25', 'Pay', 300000, 'scheduled', false, null, null, 312000],
      // December's share of the car, a yearly target, was for the 15th, before there was money for it. So it goes now.
      ['2026-12-25', 'car', -137100, 'saving', true, null, null, 174900],
      ['2026-12-26', 'food', -5000, 'target', false, -5000, 5000, 169900],
      ['2026-12-28', 'Netflix', -1000, 'scheduled', false, null, null, 168900],
      ['2027-01-01', 'Rent', -150000, 'scheduled', false, null, null, 18900],
      // What food had left over from December.
      ['2027-01-02', 'food', -5000, 'target', false, -5000, 5000, 13900],
      ['2027-01-09', 'food', -5000, 'target', false, -5000, 5000, 8900],
      ['2027-01-10', 'Gym', -3000, 'scheduled', false, null, null, 5900],
      // December's pay went on January's bills, then on December's share of the car, until it ran out. The £4,000 falling due isn't listed.
      ['2027-01-15', 'car', 0, 'saving', false, -262900, 0, 5900],
      ['2027-01-16', 'food', 0, 'target', false, -5000, 0, 5900],
      ['2027-01-23', 'food', 0, 'target', false, -5000, 0, 5900],
      ['2027-01-25', 'Pay', 300000, 'scheduled', false, null, null, 305900],
      ['2027-01-25', 'car', -121000, 'saving', true, null, null, 184900],
      ['2027-01-28', 'Netflix', -1000, 'scheduled', false, null, null, 183900],
      ['2027-01-30', 'food', -5000, 'target', false, -5000, 5000, 178900],
    ]);
    expect(funded.months).toEqual([
      {
        month: '2026-12',
        opening: 20000,
        income: 300000,
        bills: -151100,
        unfunded: 0,
        alreadySpent: 0,
        closing: 168900,
        setAside: 137100,
        lowest: { date: '2026-12-19', balance: 12000, setAside: 0 },
        growth: null,
      },
      {
        month: '2027-01',
        opening: 168900,
        income: 300000,
        bills: -290000,
        // £1,419 for the car, once January's pay has made some of it up, and £100 for food.
        unfunded: 151900,
        alreadySpent: 0,
        closing: 178900,
        setAside: 121000,
        lowest: { date: '2027-01-10', balance: 5900, setAside: 137100 },
        // Without what happened last month, only later months say how their lowest point moved.
        growth: -6100,
      },
    ]);
    expect(funded.firstShortDay).toBeNull();
    expect(funded.shortPayments).toEqual([]);
  });

  it('says how far each month’s lowest point is above the month before’s, counting the days already gone', () => {
    // £500 came in on 10 November and £150 on 10 December, so before then there was less.
    const built = run({
      recent: [
        { date: '2026-11-10', amount: 50000 },
        { date: '2026-12-10', amount: 15000 },
      ],
    });
    // December was lowest on the 1st, before today, at £50; January at £59.
    expect(built.months.map((month) => month.growth)).toEqual([50000, 900]);
    expect(built.months[0]?.lowest).toEqual({ date: '2026-12-01', balance: 5000, setAside: 0 });
  });

  it('says when money runs out, and which payments it can’t cover', () => {
    const bare = run({ opening: 5000 });
    expect(bare.firstShortDay).toBe('2026-12-19');
    expect(bare.firstEmptyDay).toBe('2026-12-19');
    expect(bare.shortPayments.slice(0, 1)).toMatchObject([{ name: 'food', date: '2026-12-19', amount: -5000, balance: -3000 }]);
    expect(bare.lowest.balance).toBeLessThan(0);
  });

  describe('saving for something a year away', () => {
    // Paid £3,000 a month, £1,300 of it rent, saving £20,000 for next December.
    const saving = (fields: { rent?: number; saved?: boolean; bill?: number } = {}) =>
      forecast({
        today: '2026-12-21',
        months: 12,
        opening: 200000,
        recurring: [
          schedule({ id: 'Pay', isSalary: true, amount: 300000, anchorDate: '2026-12-25', categoryId: INCOME_CATEGORY_ID }),
          schedule({ id: 'Rent', categoryId: 'rent', amount: -(fields.rent ?? 130000), anchorDate: '2026-12-28' }),
          ...(fields.bill ? [schedule({ id: 'Bill', amount: -fields.bill, anchorDate: '2026-12-23', frequency: 'once' })] : []),
        ],
        matches: [],
        budget: {
          groups: budget.groups,
          categories: [category('rent', 1), category('house', 2)],
          targets:
            fields.saved === false
              ? []
              : [
                  {
                    categoryId: 'house',
                    month: '2026-12',
                    amount: 2000000,
                    kind: 'custom',
                    dueDate: '2027-12-15',
                    repeat: false,
                    mode: 'add',
                  },
                ],
          assignments: [],
          transactions: [{ date: '2026-12-01', amount: 200000, categoryId: INCOME_CATEGORY_ID }],
        },
        recent: [{ date: '2026-11-01', amount: 200000 }],
      });

    it('puts it away a month at a time, and never lists the £20,000', () => {
      const months = saving().months;
      // Without the target, £1,700 a month is left to build up; with it, only what it doesn't take.
      expect(
        saving({ saved: false })
          .months.slice(1)
          .every((month) => month.growth === 170000),
      ).toBe(true);
      expect(months.slice(1).every((month) => Math.abs((month.growth as number) - 16154) <= 1)).toBe(true);
      expect(months.slice(0, 2).map((month) => month.setAside)).toEqual([153847, 307694]);
      expect(months.at(-1)?.setAside).toBe(0);
      const shares = saving().events.filter((event) => event.kind === 'saving');
      expect(shares.map((event) => event.date.slice(8))).toEqual(['21', ...Array<string>(12).fill('15')]);
      expect(shares.reduce((total, event) => total + event.amount, 0)).toBe(-2000000);
      expect(saving().events.some((event) => event.kind === 'target')).toBe(false);
    });

    it('says when bills would need what’s set aside, though the accounts aren’t empty', () => {
      const dips = saving({ bill: 100000 });
      expect([dips.firstShortDay, dips.firstEmptyDay]).toEqual(['2026-12-23', null]);
      expect(dips.shortPayments.map((event) => event.name)).toEqual(['Bill']);
      expect(dips.days[2]).toEqual({ date: '2026-12-23', balance: -53847, setAside: 153847 });
    });
  });

  describe('says how much of a target is missing because of spending', () => {
    type Target = BudgetInput['targets'][number];
    const weekly: Partial<Target> = { amount: 4000, kind: 'weekly', dueDate: '2026-12-05', unit: 'week' };
    /** One category, with `assigned` and `spent` given by month, and nothing else to assign. */
    const spending = (
      target: Partial<Target>,
      assigned: Record<string, number>,
      spent: Record<string, number>,
      fields: { today?: string; months?: number; income?: number } = {},
    ) => {
      const total = Object.values(assigned).reduce((sum, amount) => sum + amount, 0);
      return forecast({
        today: fields.today ?? '2026-12-22',
        months: fields.months ?? 0,
        opening: 100000,
        recurring: [],
        matches: [],
        budget: {
          groups: budget.groups,
          categories: [category('food', 1)],
          targets: [{ categoryId: 'food', month: '2026-01', amount: 0, mode: 'add', ...target }],
          assignments: Object.entries(assigned).map(([month, amount]) => ({ month, categoryId: 'food', amount })),
          transactions: [
            { date: '2026-01-01', amount: fields.income ?? total, categoryId: INCOME_CATEGORY_ID },
            ...Object.entries(spent).map(([month, amount]) => ({ date: `${month}-02`, amount: -amount, categoryId: 'food' })),
          ],
        },
      });
    };
    const short = (result: ReturnType<typeof spending>) =>
      result.events.map((event) => [event.date, event.funded, event.alreadySpent] as const);

    it('when more has gone this month than the dates so far asked for', () => {
      const result = spending(weekly, { '2026-12': 16000 }, { '2026-12': 15000 });
      expect(short(result)).toEqual([['2026-12-26', 1000, 3000]]);
      expect(result.months[0]).toMatchObject({ unfunded: 3000, alreadySpent: 3000 });
    });

    it('even when auto budget has covered the category being overspent', () => {
      expect(short(spending(weekly, { '2026-12': 16000 }, { '2026-12': 18000 }, { income: 18000 }))).toEqual([['2026-12-26', 0, 4000]]);
    });

    it('but not when spending kept to the target and too little was assigned', () => {
      expect(short(spending(weekly, { '2026-12': 12000 }, { '2026-12': 12000 }))).toEqual([['2026-12-26', 0, 0]]);
    });

    it('and only as much as was spent, when some was never assigned', () => {
      expect(short(spending(weekly, { '2026-12': 14000 }, { '2026-12': 14000 }))).toEqual([['2026-12-26', 0, 2000]]);
    });

    it('counting it once, on the dates that go short, and never in later months', () => {
      const result = spending(weekly, { '2026-12': 16000 }, { '2026-12': 14000 }, { today: '2026-12-15', months: 1 });
      expect(short(result).slice(0, 4)).toEqual([
        ['2026-12-19', 2000, 2000],
        ['2026-12-26', 0, 4000],
        ['2027-01-02', 0, 0],
        ['2027-01-09', 0, 0],
      ]);
      expect(result.months.map((month) => month.alreadySpent)).toEqual([6000, 0]);
    });
  });

  it('shares out several incomes on one day once they’re all in', () => {
    const twice = run({
      months: 0,
      recurring: [...recurring, schedule({ id: 'Bonus', amount: 1000, anchorDate: '2026-12-25' })],
    });
    expect(twice.events.filter((event) => event.date === '2026-12-25').map((event) => event.name)).toEqual(['Bonus', 'Pay', 'car']);
  });

  it('goes by schedules alone without a budget, from when each starts matching', () => {
    const bare = forecast({
      today: '2026-12-17',
      months: 0,
      opening: 0,
      recurring: [
        schedule({ id: 'B', amount: -100, anchorDate: '2026-12-20' }),
        schedule({ id: 'A', amount: -100, anchorDate: '2026-12-20' }),
        schedule({ id: 'Gift', amount: 100, anchorDate: '2026-12-21' }),
        schedule({ id: 'Old', amount: -100, anchorDate: '2026-11-01', query: 'date >= 2026-12-15' }),
        schedule({ id: 'Undated', amount: -100 }),
      ],
      matches: [],
      budget: { groups: [], categories: [], targets: [], assignments: [], transactions: [] },
    });
    expect(bare.events.map((event) => [event.date, event.name])).toEqual([
      ['2026-12-20', 'A'],
      ['2026-12-20', 'B'],
      ['2026-12-21', 'Gift'],
    ]);
    // There's nothing on hand for them.
    expect(bare.months[0]).toMatchObject({ unfunded: 200, closing: -100 });
  });

  it('spends a category’s target again once its schedules have finished', () => {
    const food = (extra: Partial<RecurringTransaction>) => schedule({ id: 'Bill', categoryId: 'food', amount: -2000, ...extra });
    const spends = (bill: RecurringTransaction, paid: string[] = []) =>
      forecast({
        today: '2026-12-17',
        months: 2,
        opening: 100000,
        recurring: [bill],
        matches: paid.map((date) => ({ recurringId: 'Bill', date })),
        budget: { ...budget, targets: [{ categoryId: 'food', month: '2026-12', amount: 5000 }], assignments: [] },
      })
        .events.filter((event) => event.kind === 'target')
        .map((event) => event.date);
    const all = ['2026-12-31', '2027-01-31', '2027-02-28'];
    // Over before this month, or with no date to go by.
    expect(spends(food({ frequency: 'once', anchorDate: '2026-10-05' }), ['2026-10-05'])).toEqual(all);
    expect(spends(food({ anchorDate: '2026-01-05', query: 'date <= 2026-11-30' }), ['2026-11-05'])).toEqual(all);
    expect(spends(food({}))).toEqual(all);
    // One this month, paid or late, or next month.
    expect(spends(food({ frequency: 'once', anchorDate: '2026-12-05' }), ['2026-12-05'])).toEqual(all.slice(1));
    expect(spends(food({ frequency: 'once', anchorDate: '2026-11-28' }))).toEqual(all.slice(1));
    expect(spends(food({ frequency: 'once', anchorDate: '2027-01-05' }))).toEqual(all.slice(2));
    // Still going, even if the next is after the forecast ends.
    expect(spends(food({ anchorDate: '2026-12-20' }))).toEqual([]);
    expect(spends(food({ frequency: 'yearly', anchorDate: '2026-06-20' }), ['2026-06-20'])).toEqual([]);
    expect(spends(food({ frequency: 'once', anchorDate: '2028-06-20' }))).toEqual([]);
  });

  it('goes by the last of a category’s schedules to finish', () => {
    const bills = ['2027-01-05', '2026-12-20'].map((anchorDate) =>
      schedule({ id: anchorDate, categoryId: 'food', amount: -2000, frequency: 'once', anchorDate }),
    );
    const { events } = run({
      months: 2,
      recurring: bills,
      matches: [],
      budget: { ...budget, targets: [{ categoryId: 'food', month: '2026-12', amount: 5000 }] },
    });
    expect(events.filter((event) => event.kind === 'target').map((event) => event.date)).toEqual(['2027-02-28']);
  });
});

describe('forecast, playing the budget forward', () => {
  type Target = BudgetInput['targets'][number];
  const setup = (fields: {
    categories: string[];
    targets?: Target[];
    assigned?: Record<string, number>;
    income?: number;
    transactions?: BudgetInput['transactions'];
  }): BudgetInput => ({
    groups: budget.groups,
    categories: fields.categories.map((id, index) => category(id, index)),
    targets: fields.targets ?? [],
    assignments: Object.entries(fields.assigned ?? {}).map(([at, amount]) => {
      const [categoryId, month] = at.split(' ') as [string, string];
      return { categoryId, month, amount };
    }),
    transactions: [{ date: '2026-11-01', amount: fields.income ?? 0, categoryId: INCOME_CATEGORY_ID }, ...(fields.transactions ?? [])],
  });
  const yearly = (categoryId: string, amount: number, dueDate: string): Target => ({
    categoryId,
    month: '2026-01',
    amount,
    kind: 'yearly',
    dueDate,
    unit: 'year',
    mode: 'add',
  });

  it('doesn’t set money aside again for a payment already made', () => {
    const rent = schedule({ id: 'Rent', categoryId: 'rent', amount: -10000, anchorDate: '2026-12-17' });
    const events = (matches: Parameters<typeof forecast>[0]['matches']) =>
      forecast({
        today: '2026-12-17',
        months: 0,
        opening: 10000,
        recurring: [rent],
        matches,
        // £100 left to share out: food's, unless rent still needs it.
        budget: setup({ categories: ['rent', 'food'], targets: [{ categoryId: 'food', month: '2026-12', amount: 10000 }], income: 10000 }),
      }).events.map((event) => [event.name, event.amount]);
    expect(events([{ recurringId: 'Rent', date: '2026-12-16' }])).toEqual([['food', -10000]]);
    expect(events([])).toEqual([
      ['Rent', -10000],
      ['food', 0],
    ]);
  });

  it('shares out money due in that has no category, as income', () => {
    const { events } = forecast({
      today: '2026-12-17',
      months: 0,
      opening: 0,
      recurring: [schedule({ id: 'Refund', amount: 8000, anchorDate: '2026-12-20', frequency: 'once' })],
      matches: [],
      budget: setup({ categories: ['food'], targets: [{ categoryId: 'food', month: '2026-12', amount: 8000 }] }),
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
      // £50 less than the £400 set aside between them.
      opening: 35000,
      recurring: [],
      matches: [],
      budget: setup({
        categories: ['mot', 'house'],
        targets: [yearly('mot', 10000, '2026-12-22'), yearly('house', 30000, '2027-01-20')],
        assigned: { 'mot 2026-11': 10000, 'house 2026-11': 30000 },
        income: 40000,
      }),
    });
    expect(result.events).toEqual([]);
    expect(result.days.at(-1)).toEqual({ date: '2026-12-31', balance: -5000, setAside: 30000 });
    expect(result.firstShortDay).toBe('2026-12-17');
    expect(result.shortPayments).toEqual([]);
  });

  it('leaves what was set aside then out of the days already gone, a month at a time', () => {
    const result = forecast({
      today: '2026-12-17',
      months: 0,
      opening: 50000,
      recurring: [],
      matches: [],
      recent: [],
      budget: setup({
        categories: ['house'],
        targets: [yearly('house', 100000, '2027-08-20')],
        assigned: { 'house 2026-11': 10000, 'house 2026-12': 5000 },
        income: 15000,
      }),
    });
    // November's lowest was £400, with £100 set aside.
    expect(result.months[0]).toMatchObject({ lowest: { date: '2026-12-20', balance: 35000, setAside: 15000 }, growth: -5000 });
  });

  describe('as a ledger', () => {
    /** £1,000 on Tuesday 15 December: £20 on Wednesdays, a £10 bill, £40 on the 25th, and £233 saved up for by September. */
    const example = (fields: Partial<Parameters<typeof forecast>[0]> & { toAssign?: number } = {}) => {
      const { toAssign = 100000, ...rest } = fields;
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
        opening: 100000,
        recurring: [
          schedule({ id: 'y', categoryId: 'y', amount: -1000, anchorDate: '2026-12-18' }),
          schedule({ id: 'Pay', isSalary: true, amount: 200000, anchorDate: '2026-12-29', categoryId: INCOME_CATEGORY_ID }),
        ],
        matches: [],
        budget: setup({
          categories: ['x', 'y', 'z', 'f'],
          income: toAssign,
          targets: [
            target('x', { amount: 2000, kind: 'weekly', dueDate: '2026-12-16', unit: 'week' }),
            target('z', { amount: 4000, kind: 'monthly', dueDate: '2026-12-25', unit: 'month' }),
            target('f', { amount: 23300, kind: 'custom', dueDate: '2027-09-26', repeat: false }),
          ],
        }),
        ...rest,
      });
    };
    const ledger = (result: ReturnType<typeof forecast>) =>
      result.events.map((event) => [event.date, event.name, event.amount, event.balance]);

    it('lists each target, payment and share put away, with what’s left on hand', () => {
      expect(ledger(example())).toEqual([
        ['2026-12-16', 'x', -2000, 98000],
        ['2026-12-18', 'y', -1000, 97000],
        ['2026-12-23', 'x', -2000, 95000],
        ['2026-12-25', 'z', -4000, 91000],
        ['2026-12-26', 'f', -2330, 88670],
        ['2026-12-29', 'Pay', 200000, 288670],
        ['2026-12-30', 'x', -2000, 286670],
      ]);
    });

    it('lists what isn’t funded as nothing, and a share funded late when there’s money for it', () => {
      expect(ledger(example({ toAssign: 5000 }))).toEqual([
        ['2026-12-16', 'x', -2000, 98000],
        ['2026-12-18', 'y', -1000, 97000],
        ['2026-12-23', 'x', -2000, 95000],
        ['2026-12-25', 'z', 0, 95000],
        ['2026-12-26', 'f', 0, 95000],
        ['2026-12-29', 'Pay', 200000, 295000],
        ['2026-12-29', 'f', -2330, 292670],
        ['2026-12-30', 'x', -2000, 290670],
      ]);
      // The share was made up within the month, so only the £40 went unfunded.
      expect(example({ toAssign: 5000 }).months[0]?.unfunded).toBe(4000);
    });

    it('puts away every share, but never lists the £233', () => {
      const year = example({ months: 12 });
      const shares = year.events.filter((event) => event.name === 'f');
      expect(shares.map((event) => [event.date.slice(5), event.amount])).toEqual(
        ['12', '01', '02', '03', '04', '05', '06', '07', '08', '09'].map((month) => [`${month}-26`, -2330]),
      );
      expect(year.days.find((day) => day.date === '2027-09-25')?.setAside).toBe(20970);
      expect(year.days.find((day) => day.date === '2027-09-26')?.setAside).toBe(0);
    });

    it('can start later, from what’s on hand by then', () => {
      const whole = example({ months: 3 });
      const later = example({ between: { from: '2027-01-10', to: '2027-02-20' } });
      const on = (date: string) => whole.days.find((day) => day.date === date) as (typeof whole.days)[number];
      expect([later.from, later.to]).toEqual(['2027-01-10', '2027-02-20']);
      expect(later.opening).toBe(on('2027-01-09').balance + on('2027-01-09').setAside);
      expect(later.setAside).toBe(2330);
      expect(later.months[0]?.opening).toBe(on('2027-01-09').balance);
      expect(later.events).toEqual(whole.events.filter((event) => event.date >= '2027-01-10' && event.date <= '2027-02-20'));
      expect(later.months.map((month) => month.month)).toEqual(['2027-01', '2027-02']);
      // February isn't over by the 20th, so its lowest could be to come.
      expect(later.months.map((month) => month.growth)).toEqual([whole.months[1]?.growth, null]);
      // Days that have gone aren't forecast.
      expect(example({ between: { from: '2026-11-01', to: '2026-12-20' } })).toMatchObject({ from: '2026-12-15', to: '2026-12-20' });
      expect(example({ between: { from: '2026-11-01', to: '2026-11-20' } })).toMatchObject({ from: '2026-12-15', to: '2026-12-15' });
    });
  });

  describe('paying a schedule from a category with a longer target', () => {
    const paying = (
      bill: Partial<RecurringTransaction>,
      fields: { today?: string; assigned?: Record<string, number>; months?: number } = {},
    ) => {
      const assigned = fields.assigned ?? { 'car 2026-11': 55000, 'car 2026-12': 5000 };
      const total = Object.values(assigned).reduce((sum, amount) => sum + amount, 0);
      return forecast({
        today: fields.today ?? '2026-12-10',
        months: fields.months ?? 0,
        opening: 100000,
        recurring: [schedule({ id: 'Bill', categoryId: 'car', frequency: 'yearly', amount: -60000, anchorDate: '2026-12-15', ...bill })],
        matches: [],
        budget: setup({ categories: ['car'], targets: [yearly('car', 60000, '2026-12-20')], assigned, income: total }),
      });
    };
    const lines = (result: ReturnType<typeof forecast>) =>
      result.events.map((event) => [event.date, event.name, event.amount, event.fromSetAside, event.balance]);

    it('takes only what hadn’t been put away yet', () => {
      const result = paying({});
      expect([result.opening, result.setAside]).toEqual([100000, 55000]);
      expect(lines(result)).toEqual([['2026-12-15', 'Bill', -5000, 55000, 40000]]);
      // The same if the share's day comes first, as it's kept for the bill.
      expect(lines(paying({ anchorDate: '2026-12-28' }))).toEqual([['2026-12-28', 'Bill', -5000, 55000, 40000]]);
      expect(paying({ anchorDate: '2026-12-28' }, { today: '2026-12-22' }).setAside).toBe(55000);
    });

    it('isn’t listed when all of it had been put away', () => {
      const result = paying({}, { assigned: { 'car 2026-11': 60000 } });
      expect(lines(result)).toEqual([]);
      expect(result.days.at(-1)).toEqual({ date: '2026-12-31', balance: 40000, setAside: 0 });
    });

    it('lists smaller bills in full, and puts away only the rest of the month’s share', () => {
      const result = paying({ frequency: 'monthly', amount: -2000, anchorDate: '2026-12-28' });
      expect(lines(result)).toEqual([
        ['2026-12-20', 'car', -3000, 0, 42000],
        ['2026-12-28', 'Bill', -2000, 0, 40000],
      ]);
    });
  });

  it('puts money back on hand when auto budget takes back what a longer target has too much of', () => {
    const result = forecast({
      today: '2026-12-10',
      months: 0,
      opening: 100000,
      recurring: [],
      matches: [],
      budget: setup({
        categories: ['car'],
        targets: [yearly('car', 60000, '2027-02-20')],
        assigned: { 'car 2026-11': 70000 },
        income: 70000,
      }),
    });
    expect(result.setAside).toBe(70000);
    expect(result.events).toMatchObject([{ date: '2026-12-10', name: 'car', kind: 'saving', amount: 10000, late: false, balance: 40000 }]);
    expect(result.months[0]).toMatchObject({ income: 0, bills: 10000 });
  });

  it('treats a hidden category like any other', () => {
    const base = setup({
      categories: ['car', 'food', 'spare'],
      targets: [yearly('car', 60000, '2027-02-20'), { ...yearly('food', 10000, '2026-12-28'), kind: 'monthly', unit: 'month' }],
      assigned: { 'car 2026-11': 20000, 'car 2026-12': 5000, 'spare 2026-12': 3000 },
      income: 28000,
    });
    const play = (hidden: boolean) =>
      forecast({
        today: '2026-12-10',
        opening: 100000,
        recurring: [schedule({ id: 'Pay', amount: 90000, anchorDate: '2026-12-22', categoryId: INCOME_CATEGORY_ID })],
        matches: [],
        budget: { ...base, categories: base.categories.map((each) => ({ ...each, hidden })) },
      });
    const result = play(true);
    expect(result.events.map((event) => event.name)).toEqual(expect.arrayContaining(['car', 'food', 'Pay']));
    expect(result).toEqual(play(false));
  });

  it('fits a line to the lowest on hand of the whole months it shows after this one', () => {
    const play = (fields: Partial<Parameters<typeof forecast>[0]>) =>
      forecast({
        today: '2026-12-15',
        opening: 100000,
        recurring: [schedule({ id: 'Gym', amount: -3000, anchorDate: '2026-12-20' })],
        matches: [],
        budget: setup({ categories: [] }),
        ...fields,
      }).trend;
    expect(play({ months: 3 })).toEqual({ from: '2027-01', to: '2027-03', start: 94000, end: 88000, perMonth: -3000 });
    expect(play({ between: { from: '2027-02-10', to: '2027-05-15' } })).toMatchObject({ from: '2027-02', to: '2027-04', perMonth: -3000 });
    expect(play({ months: 1 })).toBeNull();
  });

  describe('says whether the budget balances', () => {
    const pay = schedule({ id: 'Pay', isSalary: true, amount: 100000, anchorDate: '2026-12-22', categoryId: INCOME_CATEGORY_ID });
    const funding = (
      recurring: RecurringTransaction[],
      targets: Target[] = [],
      fields: Partial<Parameters<typeof forecast>[0]> & {
        transactions?: BudgetInput['transactions'];
        assigned?: Record<string, number>;
      } = {},
    ) => {
      const { transactions, assigned, ...rest } = fields;
      const categories = ['rent', 'food', 'car'];
      return forecast({
        today: '2026-12-15',
        months: 0,
        opening: 20000,
        recurring,
        matches: [],
        budget: setup({ categories, targets, assigned, income: 20000, transactions }),
        ...rest,
      }).funding;
    };
    const rent = (amount: number, anchorDate = '2026-12-28') => schedule({ id: 'Rent', categoryId: 'rent', amount: -amount, anchorDate });
    const food = (amount: number): Target => ({
      ...{ categoryId: 'food', month: '2026-12', amount, kind: 'monthly', dueDate: '2026-12-30', unit: 'month', mode: 'add' },
    });

    it('when every target and payment in the next twelve months is funded, however few days are shown', () => {
      expect(funding([pay, rent(60000)], [food(30000)])).toMatchObject({ to: '2027-12-31', balances: true, gaps: [] });
      const over = funding([pay, rent(80000)], [food(30000)]);
      expect(over.balances).toBe(false);
      expect(over.gaps[0]).toMatchObject({ name: 'food', kind: 'target' });
      expect(over.gaps.at(-1)?.date.slice(0, 7)).toBe('2027-12');
      // Looking further ahead changes nothing.
      expect(funding([pay, rent(80000)], [food(30000)], { months: 24 })).toEqual(over);
    });

    it('only when the lowest on hand each month isn’t falling over the twelve whole months after this one', () => {
      // Nothing goes short, as there's plenty to start with.
      const spending = (amount: number, more: RecurringTransaction[] = []) =>
        funding([pay, schedule({ id: 'Loan', amount: -amount, anchorDate: '2026-12-28' }), ...more], [], { opening: 5000000 });
      expect(spending(110000)).toMatchObject({
        balances: false,
        gaps: [],
        trend: { from: '2027-01', to: '2027-12', start: 4980000, end: 4870000, perMonth: -10000 },
      });
      expect(spending(90000)).toMatchObject({ balances: true, trend: { start: 5010000, end: 5120000, perMonth: 10000 } });
      // Within 50p a month either way is flat.
      for (const amount of [100000, 100040, 99960]) expect(spending(amount)).toMatchObject({ balances: true, trend: { perMonth: 0 } });
      expect(spending(100060)).toMatchObject({ balances: false, trend: { perMonth: -100 } });
      // A big payment this month isn't a trend, but one partway through the year tips it.
      const once = (anchorDate: string) => [schedule({ id: 'Roof', amount: -200000, anchorDate, frequency: 'once' })];
      expect(spending(100000, once('2026-12-20'))).toMatchObject({ balances: true, trend: { perMonth: 0 } });
      expect(spending(100000, once('2027-06-20')).trend.perMonth).toBeLessThan(0);
    });

    it('but not when a bill’s category doesn’t have enough for it on the day', () => {
      // Pay comes on the 22nd, but £200 is all there is for this one on the 18th.
      expect(funding([pay, { ...rent(50000, '2026-12-18'), frequency: 'once' }]).gaps).toEqual([
        { date: '2026-12-18', name: 'Rent', kind: 'scheduled', short: 30000 },
      ]);
    });

    it('nor when there isn’t the money on hand for a payment with no category', () => {
      expect(funding([schedule({ id: 'Loan', amount: -25000, anchorDate: '2026-12-18', frequency: 'once' })]).gaps).toEqual([
        { date: '2026-12-18', name: 'Loan', kind: 'scheduled', short: 5000 },
      ]);
    });

    it('counting a longer target’s share made up later in its month, but not one missed', () => {
      const car: Target = { ...yearly('car', 130000, '2027-12-20'), kind: 'custom', repeat: false };
      const late = funding([pay], [car], { opening: 0, budget: setup({ categories: ['car'], targets: [car] }) });
      expect(late.gaps).toEqual([]);
      const missed = funding([{ ...pay, anchorDate: '2027-01-22' }], [car], {
        opening: 0,
        budget: setup({ categories: ['car'], targets: [car] }),
      });
      expect(missed.gaps).toEqual([{ date: '2026-12-20', name: 'car', kind: 'saving', short: 10000 }]);
    });

    it('and counting what a target has already spent as funded', () => {
      const spent = funding([pay], [food(20000)], {
        assigned: { 'food 2026-12': 20000 },
        transactions: [{ date: '2026-12-05', amount: -20000, categoryId: 'food' }],
      });
      expect(spent.gaps).toEqual([]);
    });
  });
});
