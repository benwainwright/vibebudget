import { describe, expect, it } from 'vitest';
import { forecast, INCOME_CATEGORY_ID, type BudgetInput, type Category, type RecurringTransaction } from '../src/index.ts';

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
    // A category with schedules spends those instead; hidden ones and ended targets spend nothing.
    { categoryId: 'gym', month: '2026-12', amount: 9900 },
    { categoryId: 'old', month: '2026-12', amount: 9900 },
    { categoryId: 'gone', month: '2026-11', amount: 9900 },
    { categoryId: 'gone', month: '2026-12', amount: null },
  ],
  assignments: [{ month: '2026-12', categoryId: 'food', amount: 5000 }],
  transactions: [{ date: '2026-12-01', amount: 20000, categoryId: INCOME_CATEGORY_ID }],
};
const run = (targets: 'funded' | 'full', fields: Partial<Parameters<typeof forecast>[0]> = {}) =>
  forecast({ today: '2026-12-17', months: 1, opening: 20000, recurring, matches, budget, targets, ...fields });

describe('forecast', () => {
  const funded = run('funded');

  it('runs to the end of the month after next, a day at a time', () => {
    expect(funded.from).toBe('2026-12-17');
    expect(funded.to).toBe('2027-01-31');
    expect(funded.days).toHaveLength(46);
    expect(funded.targets).toBe('funded');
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
      // £1,371 of the pay is set aside for the car, a yearly target, so it isn't on hand for bills.
      ['2026-12-25', 'Pay', 300000, 'scheduled', false, null, null, 174900],
      ['2026-12-26', 'food', -5000, 'target', false, -5000, 5000, 169900],
      ['2026-12-28', 'Netflix', -1000, 'scheduled', false, null, null, 168900],
      ['2027-01-01', 'Rent', -150000, 'scheduled', false, null, null, 18900],
      // What food had left over from December.
      ['2027-01-02', 'food', -5000, 'target', false, -5000, 5000, 13900],
      ['2027-01-09', 'food', -5000, 'target', false, -5000, 5000, 8900],
      ['2027-01-10', 'Gym', -3000, 'scheduled', false, null, null, 5900],
      // December's pay went on January's bills, then on December's share of the car, until it ran out.
      ['2027-01-15', 'car', -137100, 'target', false, -400000, 137100, 5900],
      ['2027-01-16', 'food', 0, 'target', false, -5000, 0, 5900],
      ['2027-01-23', 'food', 0, 'target', false, -5000, 0, 5900],
      ['2027-01-25', 'Pay', 300000, 'scheduled', false, null, null, 184900],
      ['2027-01-28', 'Netflix', -1000, 'scheduled', false, null, null, 183900],
      ['2027-01-30', 'food', -5000, 'target', false, -5000, 5000, 178900],
    ]);
    expect(funded.months).toEqual([
      {
        month: '2026-12',
        opening: 20000,
        income: 300000,
        bills: -14000,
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
        bills: -306100,
        unfunded: 272900,
        alreadySpent: 0,
        closing: 178900,
        setAside: 121000,
        lowest: { date: '2027-01-10', balance: 5900, setAside: 137100 },
        // Without what happened last month, only later months say how their lowest point moved.
        growth: -6100,
      },
    ]);
    expect(funded.unfunded).toBe(272900);
    expect(funded.firstShortDay).toBeNull();
    expect(funded.shortPayments).toEqual([]);
  });

  it('says how far each month’s lowest point is above the month before’s, counting the days already gone', () => {
    // £500 came in on 10 November and £150 on 10 December, so before then there was less.
    const built = run('funded', {
      recent: [
        { date: '2026-11-10', amount: 50000 },
        { date: '2026-12-10', amount: 15000 },
      ],
    });
    expect(built.lastMonthLowest).toEqual({ date: '2026-11-01', balance: -45000, setAside: 0 });
    // December was lowest on the 1st, before today, at £50; January at £59.
    expect(built.months.map((month) => month.growth)).toEqual([50000, 900]);
    expect(built.months[0]?.lowest).toEqual({ date: '2026-12-01', balance: 5000, setAside: 0 });
    expect(funded.lastMonthLowest).toBeNull();
  });

  it('can spend every target in full, and say when money runs out and which payments it can’t cover', () => {
    const full = run('full');
    expect(full.events.filter((event) => event.date === '2027-01-15' || event.date === '2027-01-16')).toMatchObject([
      { name: 'car', amount: -400000, funded: 137100, balance: -257000 },
      { name: 'food', amount: -5000, funded: 0, balance: -262000 },
    ]);
    expect(full.firstShortDay).toBe('2027-01-15');
    expect(full.lowest).toEqual({ date: '2027-01-23', balance: -267000, setAside: 0 });
    expect(full.shortPayments.map((event) => `${event.name} ${event.date}`)).toEqual([
      'car 2027-01-15',
      'food 2027-01-16',
      'food 2027-01-23',
    ]);
    // January's pay first covers the car and food overspent before it, so the food after it goes unfunded too.
    expect(full.events.find((event) => event.date === '2027-01-30')).toMatchObject({ name: 'food', funded: 0 });
    expect(full.unfunded).toBe(277900);
  });

  describe('saving for something a year away', () => {
    // Paid £3,000 a month, £1,300 of it rent, saving £20,000 for next December.
    const saving = (fields: { rent?: number; targets?: 'funded' | 'full'; saved?: boolean; bill?: number } = {}) =>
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
        targets: fields.targets ?? 'funded',
        recent: [{ date: '2026-11-01', amount: 200000 }],
      });

    it('doesn’t count what’s saved as a buffer, and doesn’t drop when it’s spent', () => {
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
      const spent = saving().events.find((event) => event.kind === 'target');
      expect(spent).toMatchObject({ date: '2027-12-15', amount: -2000000, fromSetAside: 2000000, setAside: 0 });
      const days = saving().days;
      const on = (date: string) => days.find((day) => day.date === date)?.balance;
      expect(on('2027-12-15')).toBe(on('2027-12-14'));
    });

    it('drops only by what wasn’t saved when it’s spent in full', () => {
      const full = saving({ rent: 160000, targets: 'full' });
      const spent = full.events.find((event) => event.kind === 'target');
      expect(spent).toMatchObject({ amount: -2000000, fromSetAside: 1880000, balance: -120000 });
      expect([full.firstShortDay, full.firstEmptyDay]).toEqual(['2027-12-15', '2027-12-15']);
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
    const yearly: Partial<Target> = { amount: 60000, kind: 'yearly', dueDate: '2027-02-10', unit: 'year' };
    /** One category, with `assigned` and `spent` given by month, and nothing else to assign. */
    const spending = (
      target: Partial<Target>,
      assigned: Record<string, number>,
      spent: Record<string, number>,
      fields: { today?: string; months?: number; targets?: 'funded' | 'full'; income?: number } = {},
    ) => {
      const total = Object.values(assigned).reduce((sum, amount) => sum + amount, 0);
      return forecast({
        today: fields.today ?? '2026-12-22',
        months: fields.months ?? 0,
        opening: 100000,
        recurring: [],
        matches: [],
        targets: fields.targets ?? 'funded',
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
      // The same when targets are spent in full.
      expect(short(spending(weekly, { '2026-12': 16000 }, { '2026-12': 15000 }, { targets: 'full' }))).toEqual([
        ['2026-12-26', 1000, 3000],
      ]);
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

    it('for a longer target, when what was saved for it has been spent, whichever month that was', () => {
      const saved = { '2026-10': 30000, '2026-11': 30000 };
      const result = spending(yearly, saved, { '2026-11': 10000 }, { months: 14 });
      // Only the next time it's due: the year after hasn't been saved for, or spent.
      expect(short(result)).toEqual([
        ['2027-02-10', 50000, 10000],
        ['2028-02-10', 0, 0],
      ]);
      expect(short(spending(yearly, saved, {}, { months: 2 }))).toEqual([['2027-02-10', 60000, 0]]);
    });

    it('but not from spending on a longer target that was due earlier this month', () => {
      const paid = spending({ ...yearly, dueDate: '2026-12-10' }, { '2026-11': 60000 }, { '2026-12': 60000 }, { months: 12 });
      expect(short(paid)).toEqual([['2027-12-10', 0, 0]]);
      // Nor when it doesn't come round again.
      expect(short(spending({ ...yearly, dueDate: '2026-11-10', repeat: false }, { '2026-11': 60000 }, { '2026-11': 60000 }))).toEqual([]);
    });
  });

  it('shares out several incomes on one day once they’re all in', () => {
    const twice = run('funded', {
      months: 0,
      recurring: [...recurring, schedule({ id: 'Bonus', amount: 1000, anchorDate: '2026-12-25' })],
    });
    expect(twice.events.filter((event) => event.date === '2026-12-25').map((event) => event.name)).toEqual(['Bonus', 'Pay']);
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
      targets: 'funded',
    });
    expect(bare.events.map((event) => [event.date, event.name])).toEqual([
      ['2026-12-20', 'A'],
      ['2026-12-20', 'B'],
      ['2026-12-21', 'Gift'],
    ]);
    expect(bare.months[0]).toMatchObject({ unfunded: 0, closing: -100 });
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
        targets: 'full',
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
    const { events } = run('full', {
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
        targets: 'funded',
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
      targets: 'funded',
      budget: setup({ categories: ['food'], targets: [{ categoryId: 'food', month: '2026-12', amount: 8000 }] }),
    });
    expect(events.map((event) => [event.name, event.funded, event.balance])).toEqual([
      ['Refund', null, 8000],
      ['food', 8000, 0],
    ]);
  });

  it('doesn’t call a payment short when what was saved for it pays it, even with too little on hand', () => {
    const result = forecast({
      today: '2026-12-17',
      months: 0,
      // £50 less than the £400 set aside between them.
      opening: 35000,
      recurring: [],
      matches: [],
      targets: 'funded',
      budget: setup({
        categories: ['mot', 'house'],
        targets: [yearly('mot', 10000, '2026-12-22'), yearly('house', 30000, '2027-01-20')],
        assigned: { 'mot 2026-11': 10000, 'house 2026-11': 30000 },
        income: 40000,
      }),
    });
    expect(result.events).toMatchObject([{ name: 'mot', amount: -10000, fromSetAside: 10000, balance: -5000, setAside: 30000 }]);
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
      targets: 'funded',
      recent: [],
      budget: setup({
        categories: ['house'],
        targets: [yearly('house', 100000, '2027-08-20')],
        assigned: { 'house 2026-11': 10000, 'house 2026-12': 5000 },
        income: 15000,
      }),
    });
    expect(result.lastMonthLowest).toEqual({ date: '2026-11-01', balance: 40000, setAside: 10000 });
    expect(result.months[0]).toMatchObject({ lowest: { date: '2026-12-01', balance: 35000, setAside: 15000 }, growth: -5000 });
  });
});
