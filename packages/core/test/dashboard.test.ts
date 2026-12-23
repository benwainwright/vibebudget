import { describe, expect, it } from 'vitest';
import { billsAtRisk, payPeriod, upcomingPayments, type BudgetMonth, type RecurringTransaction } from '../src/index.ts';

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
const pay = schedule({ id: 'pay', isSalary: true, amount: 300000, anchorDate: '2026-11-25' });

describe('payPeriod', () => {
  it('runs from the last pay day to the day before the next', () => {
    expect(payPeriod([pay], '2026-12-16')).toEqual({ from: '2026-11-25', to: '2026-12-24', fromPay: true });
    expect(payPeriod([pay], '2026-12-25')).toEqual({ from: '2026-12-25', to: '2027-01-24', fromPay: true });
  });

  it('falls back to the calendar month without pay, or at either end', () => {
    expect(payPeriod([], '2026-12-16')).toEqual({ from: '2026-12-01', to: '2026-12-31', fromPay: false });
    const first = schedule({ id: 'first', isSalary: true, frequency: 'once', anchorDate: '2026-12-20' });
    expect(payPeriod([first], '2026-12-16')).toEqual({ from: '2026-12-01', to: '2026-12-19', fromPay: true });
    const last = { ...first, anchorDate: '2026-12-10' };
    expect(payPeriod([last], '2026-12-16')).toEqual({ from: '2026-12-10', to: '2026-12-31', fromPay: true });
  });
});

describe('billsAtRisk', () => {
  const line = (id: string, available: number) => ({ id, name: id, available }) as BudgetMonth['groups'][number]['categories'][number];
  const budget = {
    groups: [{ categories: [line('rent', 50000), line('gym', 5000), line('phone', -1000), line('fun', 0)] }],
  } as unknown as BudgetMonth;
  const period = { from: '2026-11-25', to: '2026-12-24', fromPay: true };

  it('lists categories that cannot cover the bills still to pay this period', () => {
    const recurring = [
      schedule({ id: 'Rent', categoryId: 'rent', amount: -100000, anchorDate: '2026-12-20' }),
      schedule({ id: 'Gym', categoryId: 'gym', amount: -3500, anchorDate: '2026-12-03' }),
      schedule({ id: 'Phone', categoryId: 'phone', amount: -2000, anchorDate: '2026-12-01' }),
      schedule({ id: 'Paid', categoryId: 'phone', amount: -2000, anchorDate: '2026-12-02' }),
      schedule({ id: 'Refund', categoryId: 'fun', amount: 500, anchorDate: '2026-12-10' }),
      schedule({ id: 'Unknown', categoryId: null, amount: -500, anchorDate: '2026-12-10' }),
      schedule({ id: 'Gone', categoryId: 'deleted', amount: -500, anchorDate: '2026-12-10' }),
      schedule({ id: 'Vague', categoryId: 'fun', amount: null, anchorDate: '2026-12-10' }),
    ];
    const risks = billsAtRisk(budget, recurring, [{ recurringId: 'Paid', date: '2026-12-02' }], period, '2026-12-16');
    expect(risks).toEqual([
      {
        categoryId: 'phone',
        name: 'phone',
        available: -1000,
        needed: 2000,
        short: 2000,
        payments: [{ recurringId: 'Phone', name: 'Phone', date: '2026-12-01', amount: -2000, status: 'late' }],
      },
      {
        categoryId: 'rent',
        name: 'rent',
        available: 50000,
        needed: 100000,
        short: 50000,
        payments: [{ recurringId: 'Rent', name: 'Rent', date: '2026-12-20', amount: -100000, status: 'due' }],
      },
    ]);
  });

  it('pays bills after this month from what the later month has of its own first', () => {
    const month = (available: Record<string, number>) =>
      ({ groups: [{ categories: Object.entries(available).map(([id, amount]) => line(id, amount)) }] }) as unknown as BudgetMonth;
    const recurring = ['covered', 'part', 'over', 'leftover', 'taken'].flatMap((id) => [
      schedule({ id: `${id} Dec`, categoryId: id, amount: -1000, anchorDate: '2026-12-29', frequency: 'once' }),
      schedule({ id: `${id} Jan`, categoryId: id, amount: -5000, anchorDate: '2027-01-08', frequency: 'once' }),
    ]);
    // December's is paid, or it only has January's.
    recurring.push(schedule({ id: 'paid Jan', categoryId: 'paid', amount: -5000, anchorDate: '2027-01-08', frequency: 'once' }));
    const risks = billsAtRisk(
      month({ covered: 1000, part: 1000, over: -9000, leftover: 6000, taken: 1000, paid: 0 }),
      recurring,
      [],
      { from: '2026-12-23', to: '2027-01-21', fromPay: true },
      '2026-12-23',
      // Each has what's left over from December in it, but not the overspending.
      month({ covered: 6000, part: 4000, over: 5000, leftover: 6000, taken: 500, paid: 5000 }),
    );
    expect(risks.map((risk) => [risk.name, risk.needed, risk.short, risk.payments.map((payment) => payment.amount)])).toEqual([
      // December's bill is still short, though January's money covers January's.
      ['over', 1000, 1000, [-1000]],
      ['part', 3000, 2000, [-1000, -2000]],
      ['taken', 6000, 5000, [-1000, -5000]],
    ]);
  });

  it('leaves out payments from before a schedule starts', () => {
    const recurring = [schedule({ id: 'New', categoryId: 'fun', amount: -500, anchorDate: '2027-01-10' })];
    expect(billsAtRisk(budget, recurring, [], period, '2026-12-16')).toEqual([]);
  });

  it('orders payments in a category, and categories with the same first date by name', () => {
    const recurring = [
      schedule({ id: 'B', categoryId: 'fun', amount: -100, anchorDate: '2026-12-20' }),
      schedule({ id: 'A', categoryId: 'fun', amount: -100, anchorDate: '2026-12-20' }),
      schedule({ id: 'C', categoryId: 'fun', amount: -100, anchorDate: '2026-12-18' }),
      schedule({ id: 'D', categoryId: 'phone', amount: -100, anchorDate: '2026-12-18' }),
      schedule({ id: 'E', categoryId: 'gym', amount: -100, anchorDate: '2026-12-18', frequency: 'weekly' }),
      schedule({ id: 'F', categoryId: 'rent', amount: -60000, anchorDate: '2026-12-18' }),
    ];
    const risks = billsAtRisk(budget, recurring, [], period, '2026-12-16');
    expect(risks.map((risk) => [risk.name, risk.payments.map((payment) => payment.name)])).toEqual([
      ['fun', ['C', 'A', 'B']],
      ['phone', ['D']],
      ['rent', ['F']],
    ]);
  });
});

describe('upcomingPayments', () => {
  it('lists the next week’s payments, and ones that never came, until a transaction matches them', () => {
    const recurring = [
      schedule({ id: 'Gym', amount: -3500, anchorDate: '2026-10-18' }),
      schedule({ id: 'Bins', amount: -1000, anchorDate: '2026-11-18', frequency: 'once' }),
      schedule({ id: 'Rent', amount: -100000, anchorDate: '2026-10-01' }),
      schedule({ id: 'Phone', anchorDate: '2026-10-21' }),
      // Starts later, or only matches from later: nothing earlier is overdue.
      schedule({ id: 'New', amount: -100, anchorDate: '2026-12-12', frequency: 'weekly' }),
      schedule({ id: 'Moved', amount: -100, anchorDate: '2026-01-10', query: 'date >= 2026-12-11' }),
      schedule({ id: 'Unscheduled', amount: -100 }),
    ];
    const matches = [
      { recurringId: 'Rent', date: '2026-12-01' },
      { recurringId: 'Phone', date: '2026-11-20' },
    ];
    expect(upcomingPayments(recurring, matches, '2026-12-15').map((payment) => [payment.date, payment.name, payment.status])).toEqual([
      // A month back at most: October's gym payment has dropped off.
      ['2026-11-18', 'Bins', 'late'],
      ['2026-11-18', 'Gym', 'late'],
      ['2026-12-12', 'New', 'late'],
      ['2026-12-18', 'Gym', 'due'],
      ['2026-12-19', 'New', 'due'],
      ['2026-12-21', 'Phone', 'due'],
    ]);
  });

  it('looks as far ahead as asked, with overdue ones only when that takes in today', () => {
    const changes = [{ due: '2027-02-18', date: '2027-02-10', amount: -4000, splits: [] }];
    const recurring = [schedule({ id: 'Gym', amount: -3500, anchorDate: '2026-11-18', changes })];
    const dates = (from: string, to: string) =>
      upcomingPayments(recurring, [], '2026-12-15', { from, to }).map((payment) => [payment.date, payment.status]);
    expect(dates('2026-12-15', '2027-01-18')).toEqual([
      ['2026-11-18', 'late'],
      ['2026-12-18', 'due'],
      ['2027-01-18', 'due'],
    ]);
    expect(dates('2026-12-16', '2027-02-17')).toEqual([
      ['2026-12-18', 'due'],
      ['2027-01-18', 'due'],
      ['2027-02-10', 'due'],
    ]);
  });
});
