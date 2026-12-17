import { describe, expect, it } from 'vitest';
import { forecast, ruleOf, type BudgetMonth, type RecurringTransaction } from '../src/index.ts';

const schedule = (fields: Partial<RecurringTransaction> & { id: string }): RecurringTransaction => ({
  name: fields.id,
  nextDate: null,
  matchFrom: null,
  endDate: null,
  frequency: 'monthly',
  categoryId: null,
  conditions: [],
  sortOrder: 0,
  amount: null,
  anchorDate: null,
  isSalary: false,
  ...fields,
});
type Line = BudgetMonth['groups'][number]['categories'][number];
const line = (id: string, fields: Partial<Line> = {}) =>
  ({ id, name: id, assigned: 0, available: 0, target: null, targetRule: null, ...fields }) as Line;
const budget = (month: string, categories: Line[]) => ({ month, groups: [{ categories }] }) as unknown as BudgetMonth;

const recurring = [
  schedule({ id: 'Pay', isSalary: true, amount: 300000, anchorDate: '2026-11-25' }),
  schedule({ id: 'Rent', categoryId: 'rent', amount: -150000, anchorDate: '2026-12-01' }),
  schedule({ id: 'Gym', categoryId: 'gym', amount: -3000, anchorDate: '2026-12-10' }),
  schedule({ id: 'Netflix', amount: -1000, anchorDate: '2026-12-28' }),
  schedule({ id: 'Insurance', categoryId: 'insurance', frequency: 'yearly', amount: -50000, anchorDate: '2027-06-01' }),
  schedule({ id: 'Vague', amount: null, anchorDate: '2026-12-20' }),
];
const matches = [
  { recurringId: 'Pay', date: '2026-11-25' },
  { recurringId: 'Rent', date: '2026-12-01' },
];
const yearly = (amount: number, dueDate: string) => ruleOf({ kind: 'yearly', amount, dueDate, unit: 'year', mode: 'add' });
const december = budget('2026-12', [
  line('rent', { assigned: 150000 }),
  line('gym', { assigned: 3000, available: 3000 }),
  line('food', { assigned: 40000, available: 15001 }),
  line('fun', { assigned: 6200 }),
  line('car', { available: 20000, targetRule: yearly(60000, '2027-01-15') }),
  line('insurance', { available: 10000, targetRule: yearly(50000, '2027-06-01') }),
]);
const january = budget('2027-01', [line('food', { assigned: 31000 }), line('gym', { target: 3000 })]);

describe('forecast', () => {
  const result = forecast({
    today: '2026-12-17',
    months: 1,
    opening: 2000,
    recurring,
    matches,
    budgets: [december, january],
    spending: true,
  });

  it('runs to the end of the month after next, a day at a time', () => {
    expect(result.from).toBe('2026-12-17');
    expect(result.to).toBe('2027-01-31');
    expect(result.days).toHaveLength(46);
  });

  it('puts schedules and savings targets on their dates, a late one today, and money in before money out', () => {
    expect(result.events.map((event) => [event.date, event.name, event.amount, event.kind, event.late, event.balance])).toEqual([
      ['2026-12-17', 'Gym', -3000, 'scheduled', true, -1000],
      ['2026-12-25', 'Pay', 300000, 'scheduled', false, 290999],
      ['2026-12-28', 'Netflix', -1000, 'scheduled', false, 286999],
      ['2027-01-01', 'Rent', -150000, 'scheduled', false, 132999],
      ['2027-01-10', 'Gym', -3000, 'scheduled', false, 119199],
      ['2027-01-15', 'car', -60000, 'target', false, 53199],
      ['2027-01-25', 'Pay', 300000, 'scheduled', false, 341199],
      ['2027-01-28', 'Netflix', -1000, 'scheduled', false, 336599],
    ]);
  });

  it('spreads the rest of the budget over each month, less its bills', () => {
    // Food's £150.01 left this month: £10.01 today, then £10 a day. Gym's money is all for its bill.
    expect(result.days.slice(0, 2)).toEqual([
      { date: '2026-12-17', balance: -2001 },
      { date: '2026-12-18', balance: -3001 },
    ]);
    expect(result.months).toEqual([
      {
        month: '2026-12',
        opening: 2000,
        income: 300000,
        bills: -4000,
        spending: -15001,
        closing: 282999,
        lowest: { date: '2026-12-24', balance: -9001 },
      },
      // January: food as assigned, fun as assigned this month, gym and rent only their bills.
      {
        month: '2027-01',
        opening: 282999,
        income: 300000,
        bills: -214000,
        spending: -37200,
        closing: 331799,
        lowest: { date: '2027-01-24', balance: 41199 },
      },
    ]);
  });

  it('says when money runs out, and which payments it can’t cover', () => {
    expect(result.lowest).toEqual({ date: '2026-12-24', balance: -9001 });
    expect(result.firstShortDay).toBe('2026-12-17');
    expect(result.shortPayments.map((event) => event.name)).toEqual(['Gym']);
    const comfortable = forecast({ today: '2026-12-17', months: 0, opening: 1000000, recurring, matches, budgets: [december] });
    expect(comfortable.firstShortDay).toBeNull();
    expect(comfortable.shortPayments).toEqual([]);
    expect(comfortable.to).toBe('2026-12-31');
  });

  it('by default, spends only schedules and every target in full when it’s due', () => {
    const weekly = ruleOf({ kind: 'weekly', amount: 4600, dueDate: '2026-12-19', unit: 'week' });
    const budgets = [budget('2026-12', [...december.groups[0]!.categories, line('groceries', { available: 50000, targetRule: weekly })])];
    const plain = forecast({ today: '2026-12-17', months: 0, opening: 100000, recurring, matches, budgets });
    expect(plain.events.filter((event) => event.kind === 'target').map((event) => [event.date, event.name, event.amount])).toEqual([
      ['2026-12-19', 'groceries', -4600],
      ['2026-12-26', 'groceries', -4600],
    ]);
    // Food and fun have no target, so with the budget's spending left out they spend nothing.
    expect(plain.months[0]?.spending).toBe(0);
  });

  it('goes by schedules alone without a budget, from when each starts matching', () => {
    const bare = forecast({
      today: '2026-12-17',
      months: 0,
      opening: 0,
      recurring: [
        schedule({ id: 'B', amount: -100, anchorDate: '2026-12-20' }),
        schedule({ id: 'A', amount: -100, anchorDate: '2026-12-20' }),
        schedule({ id: 'Old', amount: -100, anchorDate: '2026-11-01', matchFrom: '2026-12-15' }),
        schedule({ id: 'Undated', amount: -100 }),
      ],
      matches: [],
      budgets: [],
    });
    expect(bare.events.map((event) => [event.date, event.name])).toEqual([
      ['2026-12-20', 'A'],
      ['2026-12-20', 'B'],
    ]);
    expect(bare.months[0]).toMatchObject({ spending: 0, closing: -200 });
  });
});
