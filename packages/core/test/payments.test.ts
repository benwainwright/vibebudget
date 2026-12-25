import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  automate,
  billsDue,
  computeBudget,
  expectedPayment,
  explainCategory,
  fitSplits,
  forecast,
  nextDue,
  nextPayment,
  payments,
  paymentChangeSchema,
  payPeriod,
  upcomingPayments,
  withScheduled,
  type BudgetInput,
  type PaymentChange,
  type RecurringTransaction,
} from '../src/index.ts';

const change = (fields: Partial<PaymentChange> = {}): PaymentChange => ({
  due: '2026-12-27',
  date: '2026-12-23',
  amount: 440000,
  splits: [
    { categoryId: 'income', amount: 300000 },
    { categoryId: 'expenses', amount: 140000 },
  ],
  ...fields,
});
const pay = (fields: Partial<RecurringTransaction> = {}): RecurringTransaction => ({
  id: 'pay',
  name: 'Salary',
  frequency: 'monthly',
  categoryId: 'income',
  query: 'payee ~ "acme" and amount >= 2700 and amount <= 3300',
  sortOrder: 0,
  amount: 300000,
  anchorDate: '2026-10-27',
  nextDate: null,
  isSalary: true,
  changes: [change()],
  ...fields,
});
const budget: BudgetInput = {
  groups: [{ id: 'g', name: 'All', sortOrder: 0, potId: null }],
  categories: ['bills', 'expenses'].map((id, sortOrder) => ({ id, groupId: 'g', name: id, sortOrder, hidden: false, potId: null })),
  assignments: [],
  targets: [],
  transactions: [{ date: '2026-12-01', amount: 50000, categoryId: 'income' }],
};
const seen = [
  { recurringId: 'pay', date: '2026-10-27' },
  { recurringId: 'pay', date: '2026-11-27' },
];

describe('a payment changed just once', () => {
  it('moves only that payment', () => {
    expect(payments(pay(), '2026-11-01', '2027-01-31').map((payment) => [payment.date, payment.amount])).toEqual([
      ['2026-11-27', 300000],
      ['2026-12-23', 440000],
      ['2027-01-27', 300000],
    ]);
    // Moved out of the days asked for, and a change the schedule no longer has a payment for.
    expect(payments(pay(), '2026-12-25', '2026-12-31')).toEqual([]);
    expect(payments(pay({ anchorDate: '2026-10-15' }), '2026-12-01', '2026-12-31').map(({ date }) => date)).toEqual(['2026-12-15']);
  });

  it('is what’s next, even the first one brought forward', () => {
    expect(nextDue(pay(), '2026-11-27')).toBe('2026-12-23');
    expect(nextDue(pay(), '2026-12-23')).toBe('2027-01-27');
    expect(nextPayment(pay({ anchorDate: '2026-12-27' }), null)?.date).toBe('2026-12-23');
    expect(nextPayment(pay({ frequency: 'once', anchorDate: '2026-12-27' }), null)?.date).toBe('2026-12-23');
    expect(nextPayment(pay({ anchorDate: '2026-12-27', query: 'date < 2026-12-01' }), null)).toBeNull();
  });

  it('shows as coming up on its new date, first payment or not', () => {
    const [payment] = upcomingPayments([pay({ anchorDate: '2026-12-27' })], [], '2026-12-22');
    expect(payment).toMatchObject({
      date: '2026-12-23',
      due: '2026-12-27',
      amount: 440000,
      status: 'due',
      splits: change().splits,
      usual: { amount: 300000, categoryId: 'income', isSalary: true },
    });
    expect(upcomingPayments([pay()], seen, '2026-12-24')).toMatchObject([{ date: '2026-12-23', status: 'late' }]);
  });

  it('starts the pay period when it comes', () => {
    expect(payPeriod([pay()], '2026-12-22')).toMatchObject({ from: '2026-11-27', to: '2026-12-22' });
    expect(payPeriod([pay()], '2026-12-23')).toMatchObject({ from: '2026-12-23', to: '2027-01-26' });
  });

  it('is recognised by a query with the usual amount or dates', () => {
    const arrived = { accountId: 'a', date: '2026-12-23', amount: 435000, payee: 'ACME LTD', memo: '' };
    const linked = (transaction: Partial<typeof arrived>, schedule = pay()) =>
      automate({ ...arrived, ...transaction }, [], [schedule]).recurringId;
    expect(linked({})).toBe('pay');
    expect(linked({}, pay({ changes: undefined }))).toBeNull();
    // Too far from what's expected, someone else's, or another time.
    expect(linked({ amount: 200000 })).toBeNull();
    expect(linked({ payee: 'Someone' })).toBeNull();
    expect(linked({ date: '2027-01-27' })).toBeNull();
    // A series that only matches from its first payment, for any amount.
    const dated = pay({ amount: null, query: 'payee ~ acme and date >= 2026-12-27', changes: [change({ amount: null, splits: [] })] });
    expect(linked({}, dated)).toBe('pay');
    expect(linked({}, pay({ amount: null }))).toBeNull();
    expect(
      explainCategory({ ...arrived, categoryId: 'income', categoryByHand: false, recurringId: 'pay' }, [], [pay()], null),
    ).toMatchObject({
      source: 'schedule',
      otherLinkedSchedule: null,
    });
  });

  it('counts each part in its own category', () => {
    const bill = pay({
      id: 'bill',
      categoryId: 'bills',
      amount: -10000,
      isSalary: false,
      changes: [
        change({
          amount: -15000,
          splits: [
            { categoryId: 'bills', amount: -8000 },
            { categoryId: 'expenses', amount: -4000 },
            { categoryId: 'expenses', amount: -3000 },
          ],
        }),
      ],
    });
    const paid = seen.map((match) => ({ ...match, recurringId: 'bill' }));
    const month = computeBudget(budget, '2026-12');
    const lines = withScheduled(month, [bill], paid, '2026-12-22').groups[0]!.categories;
    expect(lines.map((line) => [line.id, line.billsShort, line.scheduled.map((payment) => payment.amount)])).toEqual([
      ['bills', 8000, [-8000]],
      ['expenses', 7000, [-7000]],
    ]);
    expect(billsDue(month, [bill], paid, { from: '2026-12-01', to: '2026-12-26', fromPay: true }, '2026-12-22')).toMatchObject([
      { categoryId: 'bills', needed: 8000 },
      { categoryId: 'expenses', needed: 7000 },
    ]);
    const { steps } = autoBudget({
      budget,
      schedules: [bill],
      paid: new Map([['bill', paid.map(({ date }) => date)]]),
      today: '2026-12-22',
    });
    expect(steps).toMatchObject([
      { categoryId: 'bills', amount: 8000, reason: { kind: 'payment', date: '2026-12-23' } },
      { categoryId: 'expenses', amount: 7000, reason: { kind: 'payment', date: '2026-12-23' } },
    ]);
  });

  it('comes in on its new date in the forecast, with only its share to give out', () => {
    const rent = pay({
      id: 'rent',
      name: 'Rent',
      categoryId: 'bills',
      amount: -400000,
      anchorDate: '2026-12-29',
      isSalary: false,
      changes: [],
    });
    const result = forecast({
      today: '2026-12-22',
      months: 0,
      opening: 50000,
      recurring: [pay(), rent],
      matches: seen,
      budget,
    });
    expect(result.events.map((event) => [event.date, event.name, event.amount, event.balance])).toEqual([
      ['2026-12-23', 'Salary', 440000, 490000],
      ['2026-12-29', 'Rent', -400000, 90000],
    ]);
  });
});

describe('fitSplits', () => {
  it('gives the first part the difference, as long as that leaves it something', () => {
    expect(fitSplits(change().splits, 435000)).toEqual([
      { categoryId: 'income', amount: 295000 },
      { categoryId: 'expenses', amount: 140000 },
    ]);
    expect(fitSplits(change().splits, 140000)).toBeNull();
    expect(fitSplits(change().splits, 100000)).toBeNull();
    expect(fitSplits([], 100000)).toBeNull();
  });
});

describe('paymentChangeSchema', () => {
  const problem = (fields: Partial<PaymentChange>) => paymentChangeSchema.safeParse({ ...change(), ...fields }).error?.issues[0]?.message;
  it('wants parts that add up, all going the same way, and none a transfer', () => {
    expect(problem({})).toBeUndefined();
    expect(problem({ amount: null, splits: [] })).toBeUndefined();
    expect(problem({ amount: 1 })).toBe('The parts must add up to the amount');
    expect(problem({ amount: null })).toBe('The parts must add up to the amount');
    expect(problem({ splits: [{ categoryId: 'income', amount: 440000 }] })).toBe('Split across at least two categories');
    const parts = (...amounts: number[]) => amounts.map((amount) => ({ categoryId: 'income', amount }));
    expect(problem({ splits: parts(540000, -100000) })).toMatch(/^Each part needs an amount/);
    expect(problem({ splits: parts(440000, 0) })).toMatch(/^Each part needs an amount/);
    expect(problem({ splits: [...parts(300000), { categoryId: 'transfer', amount: 140000 }] })).toMatch(/can’t be a transfer$/);
  });
});

describe('the ends of a range', () => {
  it('counts payments on its first and last days, changed or not', () => {
    const due = (schedule: RecurringTransaction, from: string, to: string) => payments(schedule, from, to).map((payment) => payment.date);
    // The changed one moved from the 27th to the 23rd.
    expect(due(pay(), '2026-12-23', '2026-12-26')).toEqual(['2026-12-23']);
    expect(due(pay(), '2026-12-20', '2026-12-23')).toEqual(['2026-12-23']);
    // A first payment that stands alone, before the rest of the series.
    const first = pay({ changes: [], anchorDate: '2026-12-05', nextDate: '2027-01-15' });
    expect(due(first, '2026-12-05', '2026-12-31')).toEqual(['2026-12-05']);
    expect(due(first, '2026-12-01', '2026-12-05')).toEqual(['2026-12-05']);
    expect(due(first, '2027-01-15', '2027-01-15')).toEqual(['2027-01-15']);
  });

  it('counts a payment due today as due, and one from yesterday as late', () => {
    const [payment] = payments(pay({ changes: [] }), '2026-12-27', '2026-12-27');
    expect(expectedPayment(pay(), payment!, '2026-12-27').status).toBe('due');
    expect(expectedPayment(pay(), payment!, '2026-12-28').status).toBe('late');
  });
});

describe('a schedule that starts later', () => {
  // A new job, first paying in February.
  const job = pay({ changes: [], anchorDate: '2027-02-28' });

  it('expects nothing before its first payment, though an earlier one matched it', () => {
    expect(nextDue(job, '2026-10-02')).toBe('2027-02-28');
    expect(nextDue({ ...job, query: 'payee ~ acme and date >= 2027-03-15' }, '2026-10-02')).toBe('2027-03-28');
    expect(nextDue(job, '2027-02-28')).toBe('2027-03-28');
  });

  it('is first due once its query starts, however long after its first date', () => {
    const later = (fields: Partial<RecurringTransaction>) => nextPayment(pay({ changes: [], ...fields }), null)?.date;
    expect(later({ query: 'payee ~ acme and date >= 2027-02-01' })).toBe('2027-02-27');
    expect(later({ anchorDate: '2024-01-27', query: 'payee ~ acme and date >= 2027-02-01' })).toBe('2027-02-27');
    expect(later({ frequency: 'every 5 years', query: 'payee ~ acme and date >= 2026-11-01' })).toBe('2031-10-27');
    expect(later({ frequency: 'once', query: 'payee ~ acme and date >= 2026-11-01' })).toBeUndefined();
  });

  it('marks no pay day before then', () => {
    expect(payPeriod([job], '2026-12-29')).toMatchObject({ to: '2027-02-27' });
    expect(payPeriod([job], '2027-02-10')).toMatchObject({ to: '2027-02-27' });
  });
});
