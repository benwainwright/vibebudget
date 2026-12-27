import { describe, expect, it } from 'vitest';
import {
  billsAtRisk,
  billsDue,
  type BudgetMonth,
  computeBudget,
  payPeriod,
  type RecurringTransaction,
  upcomingPayments,
} from '#src/index.ts';
import { simpleBudget, simpleSchedule, today } from './support/fixtures.ts';

const schedule = (
  fields: Partial<RecurringTransaction> & { id: string },
): RecurringTransaction => ({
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
const pay = schedule({ id: 'pay', isSalary: true, amount: 300_000, anchorDate: '2026-11-25' });

describe('payPeriod', () => {
  it('runs from the last pay day to the day before the next', () => {
    expect(payPeriod([pay], '2026-12-16')).toEqual({
      from: '2026-11-25',
      to: '2026-12-24',
      fromPay: true,
    });
    expect(payPeriod([pay], '2026-12-25')).toEqual({
      from: '2026-12-25',
      to: '2027-01-24',
      fromPay: true,
    });
  });

  it('falls back to the calendar month without pay, or at either end', () => {
    expect(payPeriod([], '2026-12-16')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
      fromPay: false,
    });
    const first = schedule({
      id: 'first',
      isSalary: true,
      frequency: 'once',
      anchorDate: '2026-12-20',
    });
    expect(payPeriod([first], '2026-12-16')).toEqual({
      from: '2026-12-01',
      to: '2026-12-19',
      fromPay: true,
    });
    const last = { ...first, anchorDate: '2026-12-10' };
    expect(payPeriod([last], '2026-12-16')).toEqual({
      from: '2026-12-10',
      to: '2026-12-31',
      fromPay: true,
    });
  });
});

const line = (id: string, available: number) =>
  ({ id, name: id, available }) as BudgetMonth['groups'][number]['categories'][number];

const month = (available: Record<string, number>) =>
  ({
    groups: [{ categories: Object.entries(available).map(([id, amount]) => line(id, amount)) }],
  }) as unknown as BudgetMonth;

describe('billsAtRisk', () => {
  const budget = {
    groups: [
      {
        categories: [line('rent', 50_000), line('gym', 5000), line('phone', -1000), line('fun', 0)],
      },
    ],
  } as unknown as BudgetMonth;
  const period = { from: '2026-11-25', to: '2026-12-24', fromPay: true };

  it('lists categories that cannot cover the bills still to pay this period', () => {
    const recurring = [
      schedule({ id: 'Rent', categoryId: 'rent', amount: -100_000, anchorDate: '2026-12-20' }),
      schedule({ id: 'Gym', categoryId: 'gym', amount: -3500, anchorDate: '2026-12-03' }),
      schedule({ id: 'Phone', categoryId: 'phone', amount: -2000, anchorDate: '2026-12-01' }),
      schedule({ id: 'Paid', categoryId: 'phone', amount: -2000, anchorDate: '2026-12-02' }),
      schedule({ id: 'Refund', categoryId: 'fun', amount: 500, anchorDate: '2026-12-10' }),
      schedule({ id: 'Unknown', categoryId: null, amount: -500, anchorDate: '2026-12-10' }),
      schedule({ id: 'Gone', categoryId: 'deleted', amount: -500, anchorDate: '2026-12-10' }),
      schedule({ id: 'Vague', categoryId: 'fun', amount: null, anchorDate: '2026-12-10' }),
    ];
    const risks = billsAtRisk({
      budget,
      recurring,
      matches: [{ recurringId: 'Paid', date: '2026-12-02' }],
      period,
      today: '2026-12-16',
    });
    expect(risks).toEqual([
      {
        categoryId: 'phone',
        name: 'phone',
        available: -1000,
        needed: 2000,
        short: 2000,
        payments: [
          {
            recurringId: 'Phone',
            name: 'Phone',
            date: '2026-12-01',
            amount: -2000,
            status: 'late',
          },
        ],
      },
      {
        categoryId: 'rent',
        name: 'rent',
        available: 50_000,
        needed: 100_000,
        short: 50_000,
        payments: [
          {
            recurringId: 'Rent',
            name: 'Rent',
            date: '2026-12-20',
            amount: -100_000,
            status: 'due',
          },
        ],
      },
    ]);
  });

  it('pays bills after this month from what the later month has of its own first', () => {
    const recurring = ['covered', 'part', 'over', 'leftover', 'taken'].flatMap((id) => [
      schedule({
        id: `${id} Dec`,
        categoryId: id,
        amount: -1000,
        anchorDate: '2026-12-29',
        frequency: 'once',
      }),
      schedule({
        id: `${id} Jan`,
        categoryId: id,
        amount: -5000,
        anchorDate: '2027-01-08',
        frequency: 'once',
      }),
    ]);

    recurring.push(
      schedule({
        id: 'paid Jan',
        categoryId: 'paid',
        amount: -5000,
        anchorDate: '2027-01-08',
        frequency: 'once',
      }),
    );
    const risks = billsAtRisk({
      budget: month({
        covered: 1000,
        part: 1000,
        over: -9000,
        leftover: 6000,
        taken: 1000,
        paid: 0,
      }),
      recurring,
      matches: [],
      period: { from: '2026-12-23', to: '2027-01-21', fromPay: true },
      today: '2026-12-23',

      later: month({
        covered: 6000,
        part: 4000,
        over: 5000,
        leftover: 6000,
        taken: 500,
        paid: 5000,
      }),
    });
    expect(
      risks.map((risk) => [
        risk.name,
        risk.needed,
        risk.short,
        risk.payments.map((payment) => payment.amount),
      ]),
    ).toEqual([
      ['over', 1000, 1000, [-1000]],
      ['part', 3000, 2000, [-1000, -2000]],
      ['taken', 6000, 5000, [-1000, -5000]],
    ]);
  });

  it('leaves out payments from before a schedule starts', () => {
    const recurring = [
      schedule({ id: 'New', categoryId: 'fun', amount: -500, anchorDate: '2027-01-10' }),
    ];
    expect(billsAtRisk({ budget, recurring, matches: [], period, today: '2026-12-16' })).toEqual(
      [],
    );
  });

  it('orders payments in a category, and categories with the same first date by name', () => {
    const recurring = [
      schedule({ id: 'B', categoryId: 'fun', amount: -100, anchorDate: '2026-12-20' }),
      schedule({ id: 'A', categoryId: 'fun', amount: -100, anchorDate: '2026-12-20' }),
      schedule({ id: 'C', categoryId: 'fun', amount: -100, anchorDate: '2026-12-18' }),
      schedule({ id: 'D', categoryId: 'phone', amount: -100, anchorDate: '2026-12-18' }),
      schedule({
        id: 'E',
        categoryId: 'gym',
        amount: -100,
        anchorDate: '2026-12-18',
        frequency: 'weekly',
      }),
      schedule({ id: 'F', categoryId: 'rent', amount: -60_000, anchorDate: '2026-12-18' }),
    ];
    const risks = billsAtRisk({ budget, recurring, matches: [], period, today: '2026-12-16' });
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
      schedule({ id: 'Rent', amount: -100_000, anchorDate: '2026-10-01' }),
      schedule({ id: 'Phone', anchorDate: '2026-10-21' }),

      schedule({ id: 'New', amount: -100, anchorDate: '2026-12-12', frequency: 'weekly' }),
      schedule({
        id: 'Moved',
        amount: -100,
        anchorDate: '2026-01-10',
        query: 'date >= 2026-12-11',
      }),
      schedule({ id: 'Unscheduled', amount: -100 }),
    ];
    const matches = [
      { recurringId: 'Rent', date: '2026-12-01' },
      { recurringId: 'Phone', date: '2026-11-20' },
    ];
    expect(
      upcomingPayments({ recurring, matches, today: '2026-12-15' }).map((payment) => [
        payment.date,
        payment.name,
        payment.status,
      ]),
    ).toEqual([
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
      upcomingPayments({ recurring, matches: [], today: '2026-12-15', from, to }).map((payment) => [
        payment.date,
        payment.status,
      ]);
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

const lines = (available: Record<string, number>, month: string) => {
  const assignments = Object.entries(available).map(([categoryId, amount]) => ({
    month,
    categoryId,
    amount,
  }));
  return computeBudget({ input: simpleBudget({ assignments }), month });
};

const bill = ({
  id,
  anchorDate,
  fields = {},
}: {
  id: string;
  anchorDate: string;
  fields?: Partial<RecurringTransaction>;
}) =>
  simpleSchedule(id, {
    categoryId: 'bills',
    amount: -10_000,
    anchorDate,
    frequency: 'once',
    ...fields,
  });

const due = ({ recurring, later }: { recurring: RecurringTransaction[]; later: number }) =>
  billsDue({
    budget: lines({ bills: 0 }, '2026-12'),
    recurring,
    matches: [],
    period: { from: '2026-12-01', to: '2027-01-20', fromPay: true },
    today,
    later: lines({ bills: later }, '2027-01'),
  }).map(({ needed, payments }) => [
    needed,
    ...payments.map(({ name, amount, status }) => `${name} ${String(amount)} ${status}`),
  ]);

describe('bills due this pay period', () => {
  it('spends a later month’s own money on its bills once, soonest first, and not on this month’s last day', () => {
    const recurring = [
      bill({ id: 'A', anchorDate: '2026-12-31' }),
      bill({ id: 'B', anchorDate: '2027-01-01' }),
      bill({ id: 'C', anchorDate: '2027-01-02' }),
    ];
    expect(due({ recurring, later: 15_000 })).toEqual([[15_000, 'A -10000 due', 'C -5000 due']]);
    expect(
      due({ recurring: [bill({ id: 'B', anchorDate: '2027-01-01' })], later: 10_000 }),
    ).toEqual([]);
  });

  it('calls one late only once its days of grace are over, and leaves out ones that need nothing', () => {
    expect(due({ recurring: [bill({ id: 'A', anchorDate: '2026-12-09' })], later: 0 })).toEqual([
      [10_000, 'A -10000 due'],
    ]);
    expect(due({ recurring: [bill({ id: 'A', anchorDate: '2026-12-08' })], later: 0 })).toEqual([
      [10_000, 'A -10000 late'],
    ]);
    const nothing = [
      bill({ id: 'Free', anchorDate: '2026-12-20', fields: { amount: 0 } }),
      bill({ id: 'Refund', anchorDate: '2026-12-20', fields: { amount: 500 } }),
      bill({ id: 'Any', anchorDate: '2026-12-20', fields: { amount: null } }),
      bill({ id: 'Nobody’s', anchorDate: '2026-12-20', fields: { categoryId: null } }),
    ];
    expect(due({ recurring: nothing, later: 0 })).toEqual([]);
  });
});
