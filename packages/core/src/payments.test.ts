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
  payPeriod,
  upcomingPayments,
  withScheduled,
  type BudgetInput,
  type PaymentChange,
  type RecurringTransaction,
} from './index.ts';

const change = (fields: Partial<PaymentChange> = {}): PaymentChange => ({
  due: '2026-12-27',
  date: '2026-12-23',
  amount: 440_000,
  splits: [
    { categoryId: 'income', amount: 300_000 },
    { categoryId: 'expenses', amount: 140_000 },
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
  amount: 300_000,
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
  transactions: [{ date: '2026-12-01', amount: 50_000, categoryId: 'income' }],
};
const seen = [
  { recurringId: 'pay', date: '2026-10-27' },
  { recurringId: 'pay', date: '2026-11-27' },
];

const withoutChanges = (schedule: RecurringTransaction): RecurringTransaction => {
  const kept = { ...schedule };
  delete kept.changes;
  return kept;
};

describe('a payment changed just once', () => {
  it('moves only that payment', () => {
    expect(payments({ schedule: pay(), from: '2026-11-01', to: '2027-01-31' }).map((payment) => [payment.date, payment.amount])).toEqual([
      ['2026-11-27', 300_000],
      ['2026-12-23', 440_000],
      ['2027-01-27', 300_000],
    ]);

    expect(payments({ schedule: pay(), from: '2026-12-25', to: '2026-12-31' })).toEqual([]);
    expect(payments({ schedule: pay({ anchorDate: '2026-10-15' }), from: '2026-12-01', to: '2026-12-31' }).map(({ date }) => date)).toEqual(
      ['2026-12-15'],
    );
  });

  it('is what’s next, even the first one brought forward', () => {
    expect(nextDue(pay(), '2026-11-27')).toBe('2026-12-23');
    expect(nextDue(pay(), '2026-12-23')).toBe('2027-01-27');
    expect(nextPayment(pay({ anchorDate: '2026-12-27' }), null)?.date).toBe('2026-12-23');
    expect(nextPayment(pay({ frequency: 'once', anchorDate: '2026-12-27' }), null)?.date).toBe('2026-12-23');
    expect(nextPayment(pay({ anchorDate: '2026-12-27', query: 'date < 2026-12-01' }), null)).toBeNull();
  });

  it('shows as coming up on its new date, first payment or not', () => {
    const [payment] = upcomingPayments({ recurring: [pay({ anchorDate: '2026-12-27' })], matches: [], today: '2026-12-22' });
    expect(payment).toMatchObject({
      date: '2026-12-23',
      due: '2026-12-27',
      amount: 440_000,
      status: 'due',
      splits: change().splits,
      usual: { amount: 300_000, categoryId: 'income', isSalary: true },
    });
    expect(upcomingPayments({ recurring: [pay()], matches: seen, today: '2026-12-24' })).toMatchObject([
      { date: '2026-12-23', status: 'late' },
    ]);
  });

  it('starts the pay period when it comes', () => {
    expect(payPeriod([pay()], '2026-12-22')).toMatchObject({ from: '2026-11-27', to: '2026-12-22' });
    expect(payPeriod([pay()], '2026-12-23')).toMatchObject({ from: '2026-12-23', to: '2027-01-26' });
  });

  it('is recognised by a query with the usual amount or dates', () => {
    const arrived = { accountId: 'a', date: '2026-12-23', amount: 435_000, payee: 'ACME LTD', memo: '' };
    const linked = (transaction: Partial<typeof arrived>, schedule = pay()) =>
      automate({ transaction: { ...arrived, ...transaction }, rules: [], recurring: [schedule] }).recurringId;
    expect(linked({})).toBe('pay');
    const unchanged = withoutChanges(pay());
    expect(linked({}, unchanged)).toBeNull();

    expect(linked({ amount: 200_000 })).toBeNull();
    expect(linked({ payee: 'Someone' })).toBeNull();
    expect(linked({ date: '2027-01-27' })).toBeNull();

    const dated = pay({ amount: null, query: 'payee ~ acme and date >= 2026-12-27', changes: [change({ amount: null, splits: [] })] });
    expect(linked({}, dated)).toBe('pay');
    expect(linked({}, pay({ amount: null }))).toBeNull();
    expect(
      explainCategory({
        transaction: { ...arrived, categoryId: 'income', categoryByHand: false, recurringId: 'pay' },
        rules: [],
        recurring: [pay()],
        payeeCategoryId: null,
      }),
    ).toMatchObject({
      source: 'schedule',
      otherLinkedSchedule: null,
    });
  });

  it('counts each part in its own category', () => {
    const bill = pay({
      id: 'bill',
      categoryId: 'bills',
      amount: -10_000,
      isSalary: false,
      changes: [
        change({
          amount: -15_000,
          splits: [
            { categoryId: 'bills', amount: -8000 },
            { categoryId: 'expenses', amount: -4000 },
            { categoryId: 'expenses', amount: -3000 },
          ],
        }),
      ],
    });
    const paid = seen.map((match) => ({ ...match, recurringId: 'bill' }));
    const month = computeBudget({ input: budget, month: '2026-12' });
    const lines = withScheduled({ budget: month, recurring: [bill], matches: paid, today: '2026-12-22' }).groups[0]!.categories;
    expect(lines.map((line) => [line.id, line.billsShort, line.scheduled.map((payment) => payment.amount)])).toEqual([
      ['bills', 8000, [-8000]],
      ['expenses', 7000, [-7000]],
    ]);
    expect(
      billsDue({
        budget: month,
        recurring: [bill],
        matches: paid,
        period: { from: '2026-12-01', to: '2026-12-26', fromPay: true },
        today: '2026-12-22',
      }),
    ).toMatchObject([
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
      amount: -400_000,
      anchorDate: '2026-12-29',
      isSalary: false,
      changes: [],
    });
    const result = forecast({
      today: '2026-12-22',
      months: 0,
      opening: 50_000,
      recurring: [pay(), rent],
      matches: seen,
      budget,
    });
    expect(result.events.map((event) => [event.date, event.name, event.amount, event.balance])).toEqual([
      ['2026-12-23', 'Salary', 440_000, 490_000],
      ['2026-12-29', 'Rent', -400_000, 90_000],
    ]);
  });
});

describe('fitSplits', () => {
  it('gives the first part the difference, as long as that leaves it something', () => {
    expect(fitSplits(change().splits, 435_000)).toEqual([
      { categoryId: 'income', amount: 295_000 },
      { categoryId: 'expenses', amount: 140_000 },
    ]);
    expect(fitSplits(change().splits, 140_000)).toBeNull();
    expect(fitSplits(change().splits, 100_000)).toBeNull();
    expect(fitSplits([], 100_000)).toBeNull();
  });
});

const due = ({ schedule, from, to }: { schedule: RecurringTransaction; from: string; to: string }) =>
  payments({ schedule, from, to }).map((payment) => payment.date);

describe('the ends of a range', () => {
  it('counts payments on its first and last days, changed or not', () => {
    expect(due({ schedule: pay(), from: '2026-12-23', to: '2026-12-26' })).toEqual(['2026-12-23']);
    expect(due({ schedule: pay(), from: '2026-12-20', to: '2026-12-23' })).toEqual(['2026-12-23']);

    const first = pay({ changes: [], anchorDate: '2026-12-05', nextDate: '2027-01-15' });
    expect(due({ schedule: first, from: '2026-12-05', to: '2026-12-31' })).toEqual(['2026-12-05']);
    expect(due({ schedule: first, from: '2026-12-01', to: '2026-12-05' })).toEqual(['2026-12-05']);
    expect(due({ schedule: first, from: '2027-01-15', to: '2027-01-15' })).toEqual(['2027-01-15']);
  });

  it('counts a payment due today as due, and one from yesterday as late', () => {
    const [payment] = payments({ schedule: pay({ changes: [] }), from: '2026-12-27', to: '2026-12-27' });
    expect(expectedPayment({ schedule: pay(), payment: payment!, today: '2026-12-27' }).status).toBe('due');
    expect(expectedPayment({ schedule: pay(), payment: payment!, today: '2026-12-28' }).status).toBe('late');
  });
});

describe('a schedule that starts later', () => {
  const job = pay({ changes: [], anchorDate: '2027-02-28' });

  it('expects nothing before its first payment, though an earlier one matched it', () => {
    expect(nextDue(job, '2026-10-02')).toBe('2027-02-28');
    expect(nextDue({ ...job, query: 'payee ~ acme and date >= 2027-03-15' }, '2026-10-02')).toBe('2027-03-28');
    expect(nextDue(job, '2027-02-28')).toBe('2027-03-28');
  });

  const later = (fields: Partial<RecurringTransaction>) => nextPayment(pay({ changes: [], ...fields }), null)?.date;

  it('is first due once its query starts, however long after its first date', () => {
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
