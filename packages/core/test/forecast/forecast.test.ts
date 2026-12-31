import { describe, expect, it } from 'bun:test';
import { type CategoryTarget, computeForecast, type RecurringTransaction } from '#src/index.ts';
import { income, simpleBudget, simpleSchedule, today } from '#test/support/fixtures.ts';
import { budget, matches, recurring, schedule } from '#test/support/forecast.ts';

const run = (fields: Partial<Parameters<typeof computeForecast>[0]> = {}) =>
  computeForecast({ today: '2026-12-17', months: 1, opening: 20_000, recurring, matches, budget, ...fields });

const spends = (bill: RecurringTransaction, paid: string[] = []) =>
  computeForecast({
    today: '2026-12-17',
    months: 2,
    opening: 100_000,
    recurring: [bill],
    matches: paid.map((date) => ({ recurringId: 'Bill', date })),
    budget: { ...budget, targets: [{ categoryId: 'food', month: '2026-12', amount: 5000 }], assignments: [] },
  })
    .events.filter((event) => event.kind === 'target')
    .map((event) => event.date);

const food = (extra: Partial<RecurringTransaction>) => schedule({ id: 'Bill', categoryId: 'food', amount: -2000, ...extra });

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
      ['2026-12-17', 'Gym', -3000, 'scheduled', true, null, null, 17_000],

      ['2026-12-19', 'food', -5000, 'target', false, -5000, 5000, 12_000],
      ['2026-12-25', 'Pay', 300_000, 'scheduled', false, null, null, 312_000],

      ['2026-12-25', 'car', -137_100, 'saving', true, null, null, 174_900],
      ['2026-12-26', 'food', -5000, 'target', false, -5000, 5000, 169_900],
      ['2026-12-28', 'Netflix', -1000, 'scheduled', false, null, null, 168_900],
      ['2027-01-01', 'Rent', -150_000, 'scheduled', false, null, null, 18_900],

      ['2027-01-02', 'food', -5000, 'target', false, -5000, 5000, 13_900],
      ['2027-01-09', 'food', -5000, 'target', false, -5000, 5000, 8900],
      ['2027-01-10', 'Gym', -3000, 'scheduled', false, null, null, 5900],

      ['2027-01-15', 'car', 0, 'saving', false, -262_900, 0, 5900],
      ['2027-01-16', 'food', 0, 'target', false, -5000, 0, 5900],
      ['2027-01-23', 'food', 0, 'target', false, -5000, 0, 5900],
      ['2027-01-25', 'Pay', 300_000, 'scheduled', false, null, null, 305_900],
      ['2027-01-25', 'car', -121_000, 'saving', true, null, null, 184_900],
      ['2027-01-28', 'Netflix', -1000, 'scheduled', false, null, null, 183_900],
      ['2027-01-30', 'food', -5000, 'target', false, -5000, 5000, 178_900],
    ]);
    expect(funded.months).toEqual([
      {
        month: '2026-12',
        opening: 20_000,
        income: 300_000,
        bills: -151_100,
        unfunded: 0,
        alreadySpent: 0,
        closing: 168_900,
        setAside: 137_100,
        lowest: { date: '2026-12-19', balance: 12_000, setAside: 0 },
        growth: null,
      },
      {
        month: '2027-01',
        opening: 168_900,
        income: 300_000,
        bills: -290_000,

        unfunded: 151_900,
        alreadySpent: 0,
        closing: 178_900,
        setAside: 121_000,
        lowest: { date: '2027-01-10', balance: 5900, setAside: 137_100 },

        growth: -6100,
      },
    ]);
    expect(funded.firstShortDay).toBeNull();
    expect(funded.shortPayments).toEqual([]);
  });

  it('says how far each month’s lowest point is above the month before’s, counting the days already gone', () => {
    const built = run({
      recent: [
        { date: '2026-11-10', amount: 50_000 },
        { date: '2026-12-10', amount: 15_000 },
      ],
    });

    expect(built.months.map((month) => month.growth)).toEqual([50_000, 900]);
    expect(built.months[0]?.lowest).toEqual({ date: '2026-12-01', balance: 5000, setAside: 0 });
  });

  it('says when money runs out, and which payments it can’t cover', () => {
    const bare = run({ opening: 5000 });
    expect(bare.firstShortDay).toBe('2026-12-19');
    expect(bare.firstEmptyDay).toBe('2026-12-19');
    expect(bare.shortPayments.slice(0, 1)).toMatchObject([{ name: 'food', date: '2026-12-19', amount: -5000, balance: -3000 }]);
    expect(bare.lowest.balance).toBeLessThan(0);
  });

  it('shares out several incomes on one day once they’re all in', () => {
    const twice = run({
      months: 0,
      recurring: [...recurring, schedule({ id: 'Bonus', amount: 1000, anchorDate: '2026-12-25' })],
    });
    expect(twice.events.filter((event) => event.date === '2026-12-25').map((event) => event.name)).toEqual(['Bonus', 'Pay', 'car']);
  });

  it('goes by schedules alone without a budget, from when each starts matching', () => {
    const bare = computeForecast({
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

    expect(bare.months[0]).toMatchObject({ unfunded: 200, closing: -100 });
  });

  it('spends a category’s target again once its schedules have finished', () => {
    const all = ['2026-12-31', '2027-01-31', '2027-02-28'];

    expect(spends(food({ frequency: 'once', anchorDate: '2026-10-05' }), ['2026-10-05'])).toEqual(all);
    expect(spends(food({ anchorDate: '2026-01-05', query: 'date <= 2026-11-30' }), ['2026-11-05'])).toEqual(all);
    expect(spends(food({}))).toEqual(all);

    expect(spends(food({ frequency: 'once', anchorDate: '2026-12-05' }), ['2026-12-05'])).toEqual(all.slice(1));
    expect(spends(food({ frequency: 'once', anchorDate: '2026-11-28' }))).toEqual(all.slice(1));
    expect(spends(food({ frequency: 'once', anchorDate: '2027-01-05' }))).toEqual(all.slice(2));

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

const forecastWith = (recurring: RecurringTransaction[], fields: Partial<Parameters<typeof computeForecast>[0]> = {}) =>
  computeForecast({ today, months: 1, opening: 0, recurring, matches: [], budget: simpleBudget(), ...fields });

const once = ({
  id,
  anchorDate,
  amount,
  fields = {},
}: {
  id: string;
  anchorDate: string;
  amount: number;
  fields?: Partial<RecurringTransaction>;
}) => simpleSchedule(id, { frequency: 'once', anchorDate, amount, ...fields });

const split = ({ due, bills, fun }: { due: string; bills: number; fun: number }) => ({
  due,
  date: due,
  amount: bills + fun,
  splits: [
    { categoryId: 'bills', amount: bills },
    { categoryId: 'fun', amount: fun },
  ],
});

const targets = (dueDate: string): CategoryTarget[] => [
  { categoryId: 'fun', month: '2026-12', amount: 12_000, kind: 'custom', mode: 'add', dueDate, repeat: false },
];

const input = (dueDate: string) => simpleBudget({ targets: targets(dueDate), transactions: [income(50_000)] });

const shares = (dueDate: string, to: string) =>
  forecastWith([], { budget: input(dueDate), opening: 50_000, between: { from: today, to } })
    .events.filter(({ kind }) => kind === 'saving')
    .map(({ date, late }) => [date, late]);

describe('the forecast', () => {
  it('counts a day’s money in before its money out, whatever their names', () => {
    const { events, firstShortDay } = forecastWith([
      once({ id: 'Bill', anchorDate: '2026-12-20', amount: -5000 }),
      once({ id: 'Pay', anchorDate: '2026-12-20', amount: 5000 }),
    ]);
    expect(events.map(({ name, balance }) => [name, balance])).toEqual([
      ['Pay', 5000],
      ['Bill', 0],
    ]);

    expect(firstShortDay).toBeNull();
  });

  it('says which payments came late, and leaves out one of any amount', () => {
    const { events } = forecastWith([
      once({ id: 'Late', anchorDate: '2026-12-14', amount: -100 }),
      once({ id: 'Today', anchorDate: today, amount: -100 }),
      once({ id: 'Any', anchorDate: '2026-12-20', amount: 0, fields: { amount: null } }),
    ]);
    expect(events.map(({ name, date, late }) => [name, date, late])).toEqual([
      ['Late', today, true],
      ['Today', today, false],
    ]);
  });

  it('has only the days asked for, and splits each month’s money into in and out', () => {
    const { days, months, opening } = forecastWith(
      [
        once({ id: 'Pay', anchorDate: '2026-12-18', amount: 5000 }),
        once({ id: 'Bill', anchorDate: '2026-12-19', amount: -2000 }),
        once({ id: 'New', anchorDate: '2027-01-04', amount: -500 }),
      ],
      {
        between: { from: '2026-12-19', to: '2027-01-05' },
      },
    );
    expect([days[0]?.date, days.at(-1)?.date, days.length]).toEqual(['2026-12-19', '2027-01-05', 18]);
    expect(opening).toBe(5000);
    expect(months.map(({ income, bills, closing }) => [income, bills, closing])).toEqual([
      [0, -2000, 3000],
      [0, -500, 2500],
    ]);
    const whole = forecastWith([
      once({ id: 'Pay', anchorDate: '2026-12-18', amount: 5000 }),
      once({ id: 'Bill', anchorDate: '2026-12-19', amount: -2000 }),
    ]);
    expect(whole.months[0]).toMatchObject({ income: 5000, bills: -2000 });
  });

  it('is short of a payment’s part a category doesn’t have, and ages only what it does', () => {
    const bill = once({
      id: 'Bill',
      anchorDate: '2026-12-21',
      amount: -8000,
      fields: { categoryId: 'bills', changes: [split({ due: '2026-12-21', bills: -5000, fun: -3000 })] },
    });
    const input = simpleBudget({
      assignments: [
        { month: '2026-12', categoryId: 'bills', amount: 5000 },
        { month: '2026-12', categoryId: 'fun', amount: 1000 },
      ],
      transactions: [income(6000)],
    });
    const [event] = forecastWith([bill], { budget: input, opening: 60_000 }).events;
    expect(event).toMatchObject({ name: 'Bill', amount: -8000, short: 2000, age: 20 });
  });

  it('treats money in without a category as income to share out, and a payment without one as nobody’s', () => {
    const targets = [{ categoryId: 'fun', month: '2027-01', amount: 4000 }];
    const { events } = forecastWith(
      [once({ id: 'Gift', anchorDate: '2027-01-04', amount: 4000 }), once({ id: 'Odd', anchorDate: '2026-12-20', amount: 0 })],
      { budget: simpleBudget({ targets }) },
    );
    expect(events.find(({ name }) => name === 'fun')).toMatchObject({ amount: -4000, funded: 4000, short: 0 });
    expect(events.find(({ name }) => name === 'Odd')).toMatchObject({ amount: 0, short: 0 });
  });

  it('shows days gone by with what was set aside then: last month’s, then this month’s', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-10', amount: 60_000, kind: 'custom', mode: 'add', dueDate: '2027-06-05', repeat: false },
    ];
    const input = simpleBudget({
      targets,
      assignments: [
        { month: '2026-11', categoryId: 'fun', amount: 1000 },
        { month: '2026-12', categoryId: 'fun', amount: 2000 },
      ],
      transactions: [income(9000, '2026-11-01')],
    });
    const result = forecastWith([], {
      budget: input,
      opening: 9000,
      recent: [{ date: '2026-12-01', amount: 4000 }],
      between: { from: today, to: '2027-01-31' },
    });

    const [december] = result.months;
    expect(december?.growth).toBe((december?.lowest.balance as number) - 4000);
    expect(december?.lowest).toMatchObject({ balance: 0 });
  });

  it('puts a share away on its day even when that’s today, or the last one shown', () => {
    expect(shares('2027-06-16', '2026-12-31')).toEqual([[today, false]]);
    expect(shares('2027-06-30', '2026-12-30')).toEqual([['2026-12-30', false]]);
    expect(shares('2027-06-15', '2026-12-31')).toEqual([[today, true]]);
  });
});

describe('the forecast, at its edges', () => {
  it('isn’t empty at nothing, only below it, and lists only payments as short', () => {
    expect(forecastWith([once({ id: 'Bill', anchorDate: '2026-12-20', amount: -5000 })], { opening: 5000 }).firstEmptyDay).toBeNull();
    const { firstEmptyDay, shortPayments } = forecastWith([
      once({ id: 'Bill', anchorDate: '2026-12-20', amount: -5000 }),
      once({ id: 'Gift', anchorDate: '2026-12-22', amount: 100 }),
    ]);
    expect(firstEmptyDay).toBe('2026-12-20');
    expect(shortPayments.map(({ name }) => name)).toEqual(['Bill']);
  });

  it('has a trend from two whole months, not one', () => {
    const drain = simpleSchedule('Drain', { anchorDate: '2026-12-20', amount: -1000 });
    expect(forecastWith([drain], { opening: 90_000, months: 1 }).trend).toBeNull();
    expect(forecastWith([drain], { opening: 90_000, months: 2 }).trend).toEqual({
      from: '2027-01',
      to: '2027-02',
      start: 88_000,
      end: 87_000,
      perMonth: -1000,
    });
  });

  it('doesn’t make up last month’s missed share with this month’s money', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-12', amount: 9000, kind: 'custom', mode: 'add', dueDate: '2027-02-20', repeat: false },
    ];
    const { events } = forecastWith([once({ id: 'Pay', anchorDate: '2027-01-25', amount: 9000 })], {
      budget: simpleBudget({ targets }),
      months: 1,
    });
    const saved = events.filter(({ kind }) => kind === 'saving').map(({ date, short, catchUp, amount }) => [date, short, catchUp, amount]);
    expect(saved).toEqual([
      ['2026-12-20', 3000, 0, 0],
      ['2027-01-20', 0, 0, 0],
      ['2027-01-25', 0, 4500, -4500],
    ]);
  });

  it('says when a missed share is made up later in the month, adding up what each pay day brings', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2027-01', amount: 9000, kind: 'custom', mode: 'add', dueDate: '2027-03-05', repeat: false },
    ];
    const shareInJanuary = (...pay: [string, number][]) => {
      const pays = pay.map(([anchorDate, amount]) => once({ id: `Pay ${anchorDate}`, anchorDate, amount }));
      const { events, months } = forecastWith(pays, { budget: simpleBudget({ targets }), months: 1 });
      const share = events.find(({ kind, date }) => kind === 'saving' && date === '2027-01-05');
      return [share?.funded, share?.short, share?.madeUp, months.find(({ month }) => month === '2027-01')?.unfunded];
    };
    expect(shareInJanuary()).toEqual([0, 3000, null, 3000]);
    expect(shareInJanuary(['2027-01-08', 1000])).toEqual([0, 2000, { amount: 1000, by: '2027-01-08' }, 2000]);
    expect(shareInJanuary(['2027-01-08', 1000], ['2027-01-15', 2000])).toEqual([0, 0, { amount: 3000, by: '2027-01-15' }, 0]);
  });

  it('counts what was spent early once, from the first date still to come, today included', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-12', amount: 1000, kind: 'weekly', mode: 'add', dueDate: '2026-12-17', unit: 'week' },
    ];

    const input = simpleBudget({
      targets,
      assignments: [{ month: '2026-12', categoryId: 'fun', amount: 3000 }],
      transactions: [income(3000), { date: '2026-12-05', amount: -3000, categoryId: 'fun' }],
    });
    for (const on of ['2026-12-16', '2026-12-17']) {
      const { events } = forecastWith([], { budget: input, today: on, months: 0 });
      expect(events.map(({ date, alreadySpent, short }) => [date, alreadySpent, short])).toEqual([
        ['2026-12-17', 1000, 0],
        ['2026-12-24', 0, 1000],
        ['2026-12-31', 0, 1000],
      ]);
    }
  });

  it('has a day gone by as it ended, with that day’s own money in it', () => {
    const [december] = forecastWith([once({ id: 'Pay', anchorDate: today, amount: 9000 })], {
      opening: 1000,
      recent: [{ date: '2026-12-15', amount: -5000 }],
      months: 0,
    }).months;
    expect(december?.lowest).toMatchObject({ date: '2026-12-15', balance: 1000 });
  });

  it('shows this month’s days gone by less what’s set aside now', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-10', amount: 60_000, kind: 'custom', mode: 'add', dueDate: '2027-06-05', repeat: false },
    ];
    const input = simpleBudget({
      targets,
      assignments: [
        { month: '2026-11', categoryId: 'fun', amount: 1000 },
        { month: '2026-12', categoryId: 'fun', amount: 2000 },
      ],
      transactions: [income(3000, '2026-11-01'), income(8000, '2026-12-10')],
    });
    const recent = [{ date: '2026-12-10', amount: 8000 }];
    const [december] = forecastWith([], { budget: input, opening: 11_000, recent, months: 0 }).months;

    expect(december?.lowest).toMatchObject({ date: '2026-12-01', balance: 0, setAside: 3000 });
  });
});

describe('two lots of pay on one day', () => {
  it('are shared out together, once both are in', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2027-01', amount: 9000, kind: 'custom', mode: 'add', dueDate: '2027-03-05', repeat: false },
    ];
    const pays = [1000, 2000].map((amount) => once({ id: `Pay ${String(amount)}`, anchorDate: '2027-01-08', amount }));
    const { events } = forecastWith(pays, { budget: simpleBudget({ targets }), months: 1 });
    expect(events.filter(({ catchUp }) => catchUp > 0).map(({ date, catchUp }) => [date, catchUp])).toEqual([['2027-01-08', 3000]]);
  });
});

describe('a bill paid late', () => {
  it('counts as the payment that was due, so it isn’t funded again', () => {
    const { events } = forecastWith(
      [
        once({ id: 'Bill', anchorDate: '2026-11-20', amount: -5000, fields: { categoryId: 'bills' } }),
        once({ id: 'Pay', anchorDate: '2026-12-18', amount: 5000 }),
        once({ id: 'Trip', anchorDate: '2026-12-20', amount: -5000, fields: { categoryId: 'fun' } }),
      ],
      {
        budget: simpleBudget({
          assignments: [{ month: '2026-12', categoryId: 'bills', amount: 5000 }],
          transactions: [income(5000)],
        }),
        opening: 5000,
      },
    );
    expect(events.map(({ name, late, short }) => [name, late, short])).toEqual([
      ['Bill', true, 0],
      ['Pay', false, 0],
      ['Trip', false, 0],
    ]);
  });
});
