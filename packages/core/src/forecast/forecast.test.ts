import { forecast, type RecurringTransaction } from '../index.ts';
import { describe, it, expect } from 'vitest';
import { schedule, recurring, budget, matches } from '../test/forecast.ts';

const run = (fields: Partial<Parameters<typeof forecast>[0]> = {}) =>
  forecast({ today: '2026-12-17', months: 1, opening: 20_000, recurring, matches, budget, ...fields });

const spends = (bill: RecurringTransaction, paid: string[] = []) =>
  forecast({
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
