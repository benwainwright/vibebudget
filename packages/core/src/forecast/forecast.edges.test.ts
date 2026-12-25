import { describe, expect, it } from 'vitest';
import { forecast, type CategoryTarget, type RecurringTransaction } from '../index.ts';
import { budget, income, schedule, today } from '../test/fixtures.ts';

const run = (recurring: RecurringTransaction[], fields: Partial<Parameters<typeof forecast>[0]> = {}) =>
  forecast({ today, months: 1, opening: 0, recurring, matches: [], budget: budget(), ...fields });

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
}) => schedule(id, { frequency: 'once', anchorDate, amount, ...fields });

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

const input = (dueDate: string) => budget({ targets: targets(dueDate), transactions: [income(50_000)] });

describe('the forecast', () => {
  it('counts a day’s money in before its money out, whatever their names', () => {
    const { events, firstShortDay } = run([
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
    const { events } = run([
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
    const { days, months, opening } = run(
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
    const whole = run([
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
    const input = budget({
      assignments: [
        { month: '2026-12', categoryId: 'bills', amount: 5000 },
        { month: '2026-12', categoryId: 'fun', amount: 1000 },
      ],
      transactions: [income(6000)],
    });
    const [event] = run([bill], { budget: input, opening: 60_000 }).events;
    expect(event).toMatchObject({ name: 'Bill', amount: -8000, short: 2000, age: 20 });
  });

  it('treats money in without a category as income to share out, and a payment without one as nobody’s', () => {
    const targets = [{ categoryId: 'fun', month: '2027-01', amount: 4000 }];
    const { events } = run(
      [once({ id: 'Gift', anchorDate: '2027-01-04', amount: 4000 }), once({ id: 'Odd', anchorDate: '2026-12-20', amount: 0 })],
      { budget: budget({ targets }) },
    );
    expect(events.find(({ name }) => name === 'fun')).toMatchObject({ amount: -4000, funded: 4000, short: 0 });
    expect(events.find(({ name }) => name === 'Odd')).toMatchObject({ amount: 0, short: 0 });
  });

  it('shows days gone by with what was set aside then: last month’s, then this month’s', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-10', amount: 60_000, kind: 'custom', mode: 'add', dueDate: '2027-06-05', repeat: false },
    ];
    const input = budget({
      targets,
      assignments: [
        { month: '2026-11', categoryId: 'fun', amount: 1000 },
        { month: '2026-12', categoryId: 'fun', amount: 2000 },
      ],
      transactions: [income(9000, '2026-11-01')],
    });
    const result = run([], {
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
    const shares = (dueDate: string, to: string) =>
      run([], { budget: input(dueDate), opening: 50_000, between: { from: today, to } })
        .events.filter(({ kind }) => kind === 'saving')
        .map(({ date, late }) => [date, late]);
    expect(shares('2027-06-16', '2026-12-31')).toEqual([[today, false]]);
    expect(shares('2027-06-30', '2026-12-30')).toEqual([['2026-12-30', false]]);
    expect(shares('2027-06-15', '2026-12-31')).toEqual([[today, true]]);
  });
});

describe('the forecast, at its edges', () => {
  it('isn’t empty at nothing, only below it, and lists only payments as short', () => {
    expect(run([once({ id: 'Bill', anchorDate: '2026-12-20', amount: -5000 })], { opening: 5000 }).firstEmptyDay).toBeNull();
    const { firstEmptyDay, shortPayments } = run([
      once({ id: 'Bill', anchorDate: '2026-12-20', amount: -5000 }),
      once({ id: 'Gift', anchorDate: '2026-12-22', amount: 100 }),
    ]);
    expect(firstEmptyDay).toBe('2026-12-20');
    expect(shortPayments.map(({ name }) => name)).toEqual(['Bill']);
  });

  it('has a trend from two whole months, not one', () => {
    const drain = schedule('Drain', { anchorDate: '2026-12-20', amount: -1000 });
    expect(run([drain], { opening: 90_000, months: 1 }).trend).toBeNull();
    expect(run([drain], { opening: 90_000, months: 2 }).trend).toEqual({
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
    const { events } = run([once({ id: 'Pay', anchorDate: '2027-01-25', amount: 9000 })], { budget: budget({ targets }), months: 1 });
    const saved = events.filter(({ kind }) => kind === 'saving').map(({ date, short, catchUp, amount }) => [date, short, catchUp, amount]);
    expect(saved).toEqual([
      ['2026-12-20', 3000, 0, 0],
      ['2027-01-20', 0, 0, 0],
      ['2027-01-25', 0, 4500, -4500],
    ]);
  });

  it('counts what was spent early once, from the first date still to come, today included', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-12', amount: 1000, kind: 'weekly', mode: 'add', dueDate: '2026-12-17', unit: 'week' },
    ];

    const input = budget({
      targets,
      assignments: [{ month: '2026-12', categoryId: 'fun', amount: 3000 }],
      transactions: [income(3000), { date: '2026-12-05', amount: -3000, categoryId: 'fun' }],
    });
    for (const on of ['2026-12-16', '2026-12-17']) {
      const { events } = run([], { budget: input, today: on, months: 0 });
      expect(events.map(({ date, alreadySpent, short }) => [date, alreadySpent, short])).toEqual([
        ['2026-12-17', 1000, 0],
        ['2026-12-24', 0, 1000],
        ['2026-12-31', 0, 1000],
      ]);
    }
  });

  it('has a day gone by as it ended, with that day’s own money in it', () => {
    const [december] = run([once({ id: 'Pay', anchorDate: today, amount: 9000 })], {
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
    const input = budget({
      targets,
      assignments: [
        { month: '2026-11', categoryId: 'fun', amount: 1000 },
        { month: '2026-12', categoryId: 'fun', amount: 2000 },
      ],
      transactions: [income(3000, '2026-11-01'), income(8000, '2026-12-10')],
    });
    const recent = [{ date: '2026-12-10', amount: 8000 }];
    const [december] = run([], { budget: input, opening: 11_000, recent, months: 0 }).months;

    expect(december?.lowest).toMatchObject({ date: '2026-12-01', balance: 0, setAside: 3000 });
  });
});
