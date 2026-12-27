import { describe, expect, it } from 'vitest';
import {
  autoBudget,
  automate,
  billsDue,
  billsShort,
  type BudgetInput,
  type CategoryTarget,
  computeBudget,
  expectedPayment,
  explainCategory,
  fitSplits,
  forecast,
  isLeftoverCounted,
  isPaid,
  nextDue,
  nextPayment,
  owedBefore,
  type PaymentChange,
  payments,
  payPeriod,
  type RecurringTransaction,
  targetDates,
  upcomingPayments,
  withScheduled,
} from '#src/index.ts';
import { shareDate } from '#src/targets.ts';
import { simpleBudget, simpleSchedule, today } from './support/fixtures.ts';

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
  categories: ['bills', 'expenses'].map((id, sortOrder) => ({
    id,
    groupId: 'g',
    name: id,
    sortOrder,
    hidden: false,
    potId: null,
  })),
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
    expect(
      payments({ schedule: pay(), from: '2026-11-01', to: '2027-01-31' }).map((payment) => [
        payment.date,
        payment.amount,
      ]),
    ).toEqual([
      ['2026-11-27', 300_000],
      ['2026-12-23', 440_000],
      ['2027-01-27', 300_000],
    ]);

    expect(payments({ schedule: pay(), from: '2026-12-25', to: '2026-12-31' })).toEqual([]);
    expect(
      payments({
        schedule: pay({ anchorDate: '2026-10-15' }),
        from: '2026-12-01',
        to: '2026-12-31',
      }).map(({ date }) => date),
    ).toEqual(['2026-12-15']);
  });

  it('is what’s next, even the first one brought forward', () => {
    expect(nextDue(pay(), '2026-11-27')).toBe('2026-12-23');
    expect(nextDue(pay(), '2026-12-23')).toBe('2027-01-27');
    expect(nextPayment(pay({ anchorDate: '2026-12-27' }), null)?.date).toBe('2026-12-23');
    expect(nextPayment(pay({ frequency: 'once', anchorDate: '2026-12-27' }), null)?.date).toBe(
      '2026-12-23',
    );
    expect(
      nextPayment(pay({ anchorDate: '2026-12-27', query: 'date < 2026-12-01' }), null),
    ).toBeNull();
  });

  it('shows as coming up on its new date, first payment or not', () => {
    const [payment] = upcomingPayments({
      recurring: [pay({ anchorDate: '2026-12-27' })],
      matches: [],
      today: '2026-12-22',
    });
    expect(payment).toMatchObject({
      date: '2026-12-23',
      due: '2026-12-27',
      amount: 440_000,
      status: 'due',
      splits: change().splits,
      usual: { amount: 300_000, categoryId: 'income', isSalary: true },
    });
    expect(
      upcomingPayments({ recurring: [pay()], matches: seen, today: '2026-12-24' }),
    ).toMatchObject([{ date: '2026-12-23', status: 'late' }]);
  });

  it('starts the pay period when it comes', () => {
    expect(payPeriod([pay()], '2026-12-22')).toMatchObject({
      from: '2026-11-27',
      to: '2026-12-22',
    });
    expect(payPeriod([pay()], '2026-12-23')).toMatchObject({
      from: '2026-12-23',
      to: '2027-01-26',
    });
  });

  it('is recognised by a query with the usual amount or dates', () => {
    const arrived = {
      accountId: 'a',
      date: '2026-12-23',
      amount: 435_000,
      payee: 'ACME LTD',
      memo: '',
    };
    const linked = (transaction: Partial<typeof arrived>, schedule = pay()) =>
      automate({ transaction: { ...arrived, ...transaction }, rules: [], recurring: [schedule] })
        .recurringId;
    expect(linked({})).toBe('pay');
    const unchanged = withoutChanges(pay());
    expect(linked({}, unchanged)).toBeNull();

    expect(linked({ amount: 200_000 })).toBeNull();
    expect(linked({ payee: 'Someone' })).toBeNull();
    expect(linked({ date: '2027-01-27' })).toBeNull();

    const dated = pay({
      amount: null,
      query: 'payee ~ acme and date >= 2026-12-27',
      changes: [change({ amount: null, splits: [] })],
    });
    expect(linked({}, dated)).toBe('pay');
    expect(linked({}, pay({ amount: null }))).toBeNull();
    expect(
      explainCategory({
        transaction: {
          ...arrived,
          categoryId: 'income',
          categoryByHand: false,
          recurringId: 'pay',
        },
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
    const lines = withScheduled({
      budget: month,
      recurring: [bill],
      matches: paid,
      today: '2026-12-22',
    }).groups[0]!.categories;
    expect(
      lines.map((line) => [
        line.id,
        line.billsShort,
        line.scheduled.map((payment) => payment.amount),
      ]),
    ).toEqual([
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
    expect(
      result.events.map((event) => [event.date, event.name, event.amount, event.balance]),
    ).toEqual([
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

const due = ({
  schedule,
  from,
  to,
}: {
  schedule: RecurringTransaction;
  from: string;
  to: string;
}) => payments({ schedule, from, to }).map((payment) => payment.date);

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
    const [payment] = payments({
      schedule: pay({ changes: [] }),
      from: '2026-12-27',
      to: '2026-12-27',
    });
    expect(
      expectedPayment({ schedule: pay(), payment: payment!, today: '2026-12-27' }).status,
    ).toBe('due');
    expect(
      expectedPayment({ schedule: pay(), payment: payment!, today: '2026-12-28' }).status,
    ).toBe('late');
  });
});

describe('a schedule that starts later', () => {
  const job = pay({ changes: [], anchorDate: '2027-02-28' });

  it('expects nothing before its first payment, though an earlier one matched it', () => {
    expect(nextDue(job, '2026-10-02')).toBe('2027-02-28');
    expect(nextDue({ ...job, query: 'payee ~ acme and date >= 2027-03-15' }, '2026-10-02')).toBe(
      '2027-03-28',
    );
    expect(nextDue(job, '2027-02-28')).toBe('2027-03-28');
  });

  const later = (fields: Partial<RecurringTransaction>) =>
    nextPayment(pay({ changes: [], ...fields }), null)?.date;

  it('is first due once its query starts, however long after its first date', () => {
    expect(later({ query: 'payee ~ acme and date >= 2027-02-01' })).toBe('2027-02-27');
    expect(later({ anchorDate: '2024-01-27', query: 'payee ~ acme and date >= 2027-02-01' })).toBe(
      '2027-02-27',
    );
    expect(
      later({ frequency: 'every 5 years', query: 'payee ~ acme and date >= 2026-11-01' }),
    ).toBe('2031-10-27');
    expect(
      later({ frequency: 'once', query: 'payee ~ acme and date >= 2026-11-01' }),
    ).toBeUndefined();
  });

  it('marks no pay day before then', () => {
    expect(payPeriod([job], '2026-12-29')).toMatchObject({ to: '2027-02-27' });
    expect(payPeriod([job], '2027-02-10')).toMatchObject({ to: '2027-02-27' });
  });
});

const asks = ({
  target,
  assigned,
  month,
}: {
  target: Partial<CategoryTarget>;
  assigned: Record<string, number>;
  month: string;
}) => {
  const input = simpleBudget({
    targets: [
      {
        categoryId: 'fun',
        month: '2025-01',
        amount: 1000,
        kind: 'custom',
        mode: 'add',
        repeat: true,
        ...target,
      },
    ],
    assignments: Object.entries(assigned).map(([each, amount]) => ({
      month: each,
      categoryId: 'fun',
      amount,
    })),
  });
  return computeBudget({ input, month }).groups[0]?.categories.find(({ id }) => id === 'fun')
    ?.target;
};

const parts = (...amounts: number[]) =>
  amounts.map((amount, index) => ({ categoryId: `c${String(index)}`, amount }));

describe('pay, bills and targets', () => {
  it('goes by your pay alone for the pay period, the latest of it', () => {
    const bill = simpleSchedule('Bill', { amount: -100, anchorDate: '2026-12-10' });
    expect(payPeriod([bill], today)).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
      fromPay: false,
    });
    const pays = ['2026-12-11', '2026-12-04'].map((anchorDate) =>
      simpleSchedule(anchorDate, { isSalary: true, frequency: 'once', anchorDate }),
    );
    expect(payPeriod(pays, today).from).toBe('2026-12-11');
  });

  it('is never short with nothing left to pay, even overspent', () => {
    expect(billsShort({ scheduled: [], available: -500 })).toBe(0);
    expect(
      billsShort({
        scheduled: [{ recurringId: 'a', name: 'a', date: today, amount: -300, status: 'due' }],
        available: -500,
      }),
    ).toBe(800);
  });

  it('settles a payment on the last of its days of grace, and one that ends on the day asked for', () => {
    const monthly = simpleSchedule('Bill', { anchorDate: '2026-12-10', amount: -100 });
    expect(isPaid({ schedule: monthly, due: '2026-12-10', paid: ['2026-12-17'] })).toBe(true);
    expect(isPaid({ schedule: monthly, due: '2026-12-10', paid: ['2026-12-18'] })).toBe(false);
  });

  it('refuses to fit a split whose first part would come to nothing, or turn round', () => {
    expect(fitSplits(parts(-300, -200), -250)).toEqual(parts(-50, -200));
    expect(fitSplits(parts(-300, -200), -200)).toBeNull();
    expect(fitSplits(parts(-300, -200), -100)).toBeNull();
    expect(fitSplits(parts(300, 200), 200)).toBeNull();
    expect(fitSplits(parts(300, 200), 100)).toBeNull();
  });

  it('counts back from a target’s date to before it', () => {
    const rule = {
      kind: 'monthly' as const,
      dueDate: '2030-06-10',
      repeat: true,
      every: 1,
      unit: 'month' as const,
    };
    expect(targetDates({ rule, start: '2026-01-01', to: '2026-02-28' })).toEqual([
      '2026-01-10',
      '2026-02-10',
    ]);
  });

  it('saves for each time a longer target comes round from when it last did', () => {
    const weeks = { dueDate: '2026-10-07', every: 10, unit: 'week' as const };
    expect(
      asks({ target: weeks, assigned: { '2026-11': 500, '2026-12': 500 }, month: '2027-01' }),
    ).toBe(500);
    expect(asks({ target: weeks, assigned: { '2027-01': 400 }, month: '2027-02' })).toBe(600);
    const days = { dueDate: '2026-10-07', every: 70, unit: 'day' as const };
    expect(
      asks({ target: days, assigned: { '2026-11': 500, '2026-12': 500 }, month: '2027-01' }),
    ).toBe(500);

    const months = { dueDate: '2025-03-10', every: 3, unit: 'month' as const };
    expect(asks({ target: months, assigned: { '2026-08': 900 }, month: '2026-11' })).toBe(500);
    expect(asks({ target: months, assigned: { '2026-10': 400 }, month: '2026-11' })).toBe(300);
  });

  it('counts next month’s leftover only for a daily or weekly refill nothing was spent from', () => {
    const weekly = {
      amount: 1,
      kind: 'weekly',
      dueDate: '2026-12-17',
      repeat: true,
      every: 1,
      unit: 'week',
    } as const;
    const isCounted = ({
      mode,
      month,
      spent = false,
    }: {
      mode: 'refill' | 'add';
      month: string;
      spent?: boolean;
    }) => isLeftoverCounted({ rule: { ...weekly, mode }, month, current: '2026-12', spent });
    expect([
      isCounted({ mode: 'refill', month: '2027-01' }),
      isCounted({ mode: 'refill', month: '2027-01', spent: true }),
      isCounted({ mode: 'refill', month: '2027-02' }),
      isCounted({ mode: 'add', month: '2027-01' }),
    ]).toEqual([true, false, false, false]);
  });
});

describe('what comes after a payment', () => {
  it('is nothing for a one-off already paid, or a schedule with no date', () => {
    const once = pay({ frequency: 'once', anchorDate: '2026-12-27', changes: [] });
    expect(nextPayment(once, '2026-12-01')).toBeNull();
    expect(nextPayment(pay({ anchorDate: null }), null)).toBeNull();
    expect(nextDue({ ...once, anchorDate: null }, '2026-12-01')).toBeNull();
  });
});

const owed = (fields: Partial<RecurringTransaction>) =>
  owedBefore({
    day: '2026-12-31',
    schedules: [
      simpleSchedule('Bill', {
        amount: -700,
        anchorDate: '2026-12-20',
        categoryId: 'bills',
        ...fields,
      }),
    ],
    paidBy: () => [],
    today,
  });

describe('what’s owed before a day', () => {
  it('adds up payments out of a category, and nothing else', () => {
    expect(owed({})).toEqual(new Map([['bills', 700]]));
    expect(owed({ frequency: 'weekly' })).toEqual(new Map([['bills', 1400]]));
    expect(owed({ categoryId: null })).toEqual(new Map());
    expect(owed({ amount: null })).toEqual(new Map());
    expect(owed({ amount: 700 })).toEqual(new Map());
  });
});

describe('a target that comes round every year', () => {
  it('starts saving again after the last time, not from when it was first set', () => {
    const yearly = { amount: 1200, kind: 'yearly', dueDate: '2027-06-10', unit: 'year' } as const;
    expect(asks({ target: yearly, assigned: { '2026-03': 400 }, month: '2026-08' })).toBe(110);
    expect(asks({ target: yearly, assigned: { '2026-07': 100 }, month: '2026-08' })).toBe(100);
  });

  it('is put away on the day it was set for, though a shorter February moves when it’s due', () => {
    const leapDay = {
      kind: 'yearly',
      mode: 'add',
      amount: 1200,
      dueDate: '2028-02-29',
      repeat: true,
      every: 1,
      unit: 'year',
    } as const;
    expect(shareDate(leapDay, '2027-01')).toBe('2027-01-29');
    expect(shareDate(leapDay, '2027-02')).toBe('2027-02-28');
  });
});
