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
      ['2026-12-25', 'Pay', 300000, 'scheduled', false, null, null, 312000],
      ['2026-12-26', 'food', -5000, 'target', false, -5000, 5000, 307000],
      ['2026-12-28', 'Netflix', -1000, 'scheduled', false, null, null, 306000],
      ['2027-01-01', 'Rent', -150000, 'scheduled', false, null, null, 156000],
      // What food had left over from December.
      ['2027-01-02', 'food', -5000, 'target', false, -5000, 5000, 151000],
      ['2027-01-09', 'food', -5000, 'target', false, -5000, 5000, 146000],
      ['2027-01-10', 'Gym', -3000, 'scheduled', false, null, null, 143000],
      // December's pay went on January's bills, then on December's share of the car, until it ran out.
      ['2027-01-15', 'car', -137100, 'target', false, -400000, 137100, 5900],
      ['2027-01-16', 'food', 0, 'target', false, -5000, 0, 5900],
      ['2027-01-23', 'food', 0, 'target', false, -5000, 0, 5900],
      ['2027-01-25', 'Pay', 300000, 'scheduled', false, null, null, 305900],
      ['2027-01-28', 'Netflix', -1000, 'scheduled', false, null, null, 304900],
      ['2027-01-30', 'food', -5000, 'target', false, -5000, 5000, 299900],
    ]);
    expect(funded.months).toEqual([
      {
        month: '2026-12',
        opening: 20000,
        income: 300000,
        bills: -14000,
        unfunded: 0,
        closing: 306000,
        lowest: { date: '2026-12-19', balance: 12000 },
        growth: null,
      },
      {
        month: '2027-01',
        opening: 306000,
        income: 300000,
        bills: -306100,
        unfunded: 272900,
        closing: 299900,
        lowest: { date: '2027-01-15', balance: 5900 },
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
    expect(built.lastMonthLowest).toEqual({ date: '2026-11-01', balance: -45000 });
    // December was lowest on the 1st, before today, at £50; January at £59.
    expect(built.months.map((month) => month.growth)).toEqual([50000, 900]);
    expect(built.months[0]?.lowest).toEqual({ date: '2026-12-01', balance: 5000 });
    expect(funded.lastMonthLowest).toBeNull();
  });

  it('can spend every target in full, and say when money runs out and which payments it can’t cover', () => {
    const full = run('full');
    expect(full.events.filter((event) => event.date === '2027-01-15' || event.date === '2027-01-16')).toMatchObject([
      { name: 'car', amount: -400000, funded: 137100, balance: -257000 },
      { name: 'food', amount: -5000, funded: 0, balance: -262000 },
    ]);
    expect(full.firstShortDay).toBe('2027-01-15');
    expect(full.lowest).toEqual({ date: '2027-01-23', balance: -267000 });
    expect(full.shortPayments.map((event) => `${event.name} ${event.date}`)).toEqual([
      'car 2027-01-15',
      'food 2027-01-16',
      'food 2027-01-23',
    ]);
    // January's pay first covers the car and food overspent before it, so the food after it goes unfunded too.
    expect(full.events.find((event) => event.date === '2027-01-30')).toMatchObject({ name: 'food', funded: 0 });
    expect(full.unfunded).toBe(277900);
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
});
