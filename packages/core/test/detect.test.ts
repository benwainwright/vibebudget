import { describe, expect, it } from 'vitest';
import {
  findSchedules,
  payeeKey,
  type RecurringTransaction,
  SPLIT_CATEGORY_ID,
  type Transaction,
  TRANSFER_CATEGORY_ID,
  valueIfKnown,
} from '#src/index.ts';
import { today } from './support/fixtures.ts';

const tx = ({
  date,
  payee,
  amount,
  extra = {},
}: {
  date: string;
  payee: string;
  amount: number;
  extra?: Partial<Transaction>;
}): Transaction => ({
  id: `t:${payee}:${date}`,
  accountId: 'acc',
  date,
  amount,
  payee,
  memo: '',
  memoByHand: false,
  note: '',
  tags: [],
  categoryId: null,
  categoryByHand: false,
  source: 'bank',
  recurringId: null,
  splits: [],
  transferAccountId: null,
  ...extra,
});

const schedule = (query: string): RecurringTransaction => ({
  id: 's',
  name: 's',
  frequency: 'monthly',
  categoryId: null,
  query,
  sortOrder: 1,
  amount: null,
  anchorDate: null,
  nextDate: null,
  isSalary: false,
});

const regular = (payee: string, extra: Partial<Transaction> = {}) =>
  ['2026-10-01', '2026-11-01', '2026-12-01'].map((date) =>
    tx({ date, payee, amount: -500, extra }),
  );

describe('finding schedules', () => {
  it('ignores card numbers, case and punctuation in payees', () => {
    expect(payeeKey('NETFLIX.COM 1234*AB')).toBe('netflix com ab');
  });

  it('spots a monthly payment of about the same amount, with its category and next date', () => {
    const categories = { '2026-09-03': null, '2026-10-03': 'films' };
    const netflix = ['2026-09-03', '2026-10-03', '2026-11-04', '2026-12-03'].map((date) =>
      tx({
        date,
        payee: 'NETFLIX.COM 1234',
        amount: -1099,
        extra: { categoryId: valueIfKnown(categories, date) ?? 'fun' },
      }),
    );
    const [found, ...rest] = findSchedules({ transactions: netflix, schedules: [], today });
    expect(rest).toEqual([]);
    expect(found).toMatchObject({
      key: 'out:netflix com:monthly:11',
      name: 'NETFLIX.COM 1234',
      frequency: 'monthly',
      amount: -1099,
      fixedAmount: true,
      categoryId: 'fun',
      count: 4,
      firstDate: '2026-09-03',
      lastDate: '2026-12-03',
      nextDate: '2027-01-03',
      query:
        'payee ~~ "NETFLIX.COM 1234" and direction = out and amount >= 9.89 and amount <= 12.09',
    });
    expect(found?.examples.map((example) => example.date)).toEqual([
      '2026-12-03',
      '2026-11-04',
      '2026-10-03',
      '2026-09-03',
    ]);
  });

  it('tells apart two series from one payee, and allows one late payment', () => {
    const apple = [
      ...['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-24', '2026-11-01', '2026-11-05'].map(
        (date) => tx({ date, payee: 'Apple', amount: -99 }),
      ),
      ...['2026-11-12', '2026-11-19', '2026-11-26', '2026-12-03', '2026-12-10'].map((date) =>
        tx({ date, payee: 'Apple', amount: -99 }),
      ),
      ...['2026-06-20', '2026-09-20', '2026-12-14'].map((date) =>
        tx({ date, payee: 'Apple', amount: -2999 }),
      ),
    ];
    const found = findSchedules({ transactions: apple, schedules: [], today });
    expect(
      found.map((suggestion) => [suggestion.frequency, suggestion.amount, suggestion.count]),
    ).toEqual([
      ['quarterly', -2999, 3],
      ['weekly', -99, 8],
    ]);
  });

  it('keeps money in from a payee apart from money out to them', () => {
    const rent = ['2026-10-01', '2026-11-01', '2026-12-01'].map((date) =>
      tx({ date, payee: 'Flatmate', amount: 40_000 }),
    );
    const bills = ['2026-10-10', '2026-11-10', '2026-12-10'].map((date) =>
      tx({ date, payee: 'Flatmate', amount: -40_000 }),
    );
    expect(
      findSchedules({ transactions: [...rent, ...bills], schedules: [], today }).map(
        ({ key, amount, count }) => [key, amount, count],
      ),
    ).toEqual([
      ['out:flatmate:monthly:400', -40_000, 3],
      ['in:flatmate:monthly:400', 40_000, 3],
    ]);
  });

  it('spots a bill whose amount changes, and income', () => {
    const power = ['2026-08-15', '2026-09-15', '2026-10-15', '2026-11-16'].map((date, index) =>
      tx({ date, payee: 'Octopus', amount: -4000 - index * 1500 }),
    );
    const pay = ['2026-11-07', '2026-11-21', '2026-12-05'].map((date) =>
      tx({ date, payee: 'Employer', amount: 150_000, extra: { categoryId: 'income' } }),
    );
    const found = findSchedules({ transactions: [...power, ...pay], schedules: [], today });
    expect(
      found.map((suggestion) => [suggestion.key, suggestion.amount, suggestion.fixedAmount]),
    ).toEqual([
      ['in:employer:fortnightly:1500', 150_000, true],
      ['out:octopus:monthly:varies', -5500, false],
    ]);
  });

  it('leaves out irregular, stopped, scheduled, dismissed and other payments', () => {
    const transactions = [
      ...['2026-11-02', '2026-11-03', '2026-11-20', '2026-12-12'].map((date) =>
        tx({ date, payee: 'Coffee', amount: -350 }),
      ),
      ...['2026-05-01', '2026-06-01', '2026-07-01'].map((date) =>
        tx({ date, payee: 'Old gym', amount: -3000 }),
      ),
      ...['2026-11-01', '2026-12-01'].map((date) => tx({ date, payee: 'Too few', amount: -500 })),
      ...regular('Linked', { recurringId: 's' }),
      ...regular('Savings', { transferAccountId: 'other', categoryId: 'transfer' }),
      ...regular('Shop', { categoryId: 'split' }),
      ...regular('1234'),
      ...regular('Free').map((transaction) => ({ ...transaction, amount: 0 })),
      ...regular('Future').map((transaction) => ({
        ...transaction,
        date: transaction.date.replace('2026', '2027'),
      })),
      ...regular('Covered'),
      ...regular('Dismissed'),
    ];
    const covered = schedule('payee = Covered');
    expect(
      findSchedules({
        transactions,
        schedules: [covered],
        today,
        dismissed: ['out:dismissed:monthly:5'],
      }),
    ).toEqual([]);
    expect(
      findSchedules({ transactions, schedules: [], today }).map((suggestion) => suggestion.name),
    ).toEqual(['Covered', 'Dismissed']);
  });
});

describe('telling schedules apart', () => {
  let made = 0;
  const tx = ({
    date,
    amount,
    fields = {},
  }: {
    date: string;
    amount: number;
    fields?: Partial<Transaction>;
  }): Transaction => ({
    id: `e${String(made++)}`,
    accountId: 'acc',
    date,
    amount,
    payee: 'Gym',
    memo: '',
    memoByHand: false,
    note: '',
    tags: [],
    categoryId: null,
    categoryByHand: false,
    source: 'bank',
    recurringId: null,
    splits: [],
    transferAccountId: null,
    ...fields,
  });
  const dates = ['2026-10-05', '2026-11-05', '2026-12-05'];

  it('finds them in any order', () => {
    const [first, second, third] = dates.map((date) => tx({ date, amount: -2000 })) as [
      Transaction,
      Transaction,
      Transaction,
    ];
    expect(
      findSchedules({ transactions: [third, first, second], schedules: [], today }),
    ).toMatchObject([{ firstDate: '2026-10-05', lastDate: '2026-12-05', count: 3 }]);
  });

  it('keeps two subscriptions to one payee apart, however they’re mixed up', () => {
    const mixed = dates.flatMap((date) => [
      tx({ date, amount: -5000 }),
      tx({ date, amount: -2000 }),
    ]);
    expect(
      findSchedules({ transactions: mixed, schedules: [], today })
        .map(({ amount }) => amount)
        .toSorted((first, second) => first - second),
    ).toEqual([-5000, -2000]);
  });

  it('keeps money in and money out apart', () => {
    const back = dates.map((date) => tx({ date: date.replace('-05', '-06'), amount: 2000 }));
    const out = dates.map((date) => tx({ date, amount: -2000 }));
    expect(
      findSchedules({ transactions: [...back, ...out], schedules: [], today }).map(
        ({ key }) => key,
      ),
    ).toEqual(['in:gym:monthly:20', 'out:gym:monthly:20']);

    expect(
      findSchedules({ transactions: [...back.slice(1), ...out.slice(1)], schedules: [], today }),
    ).toEqual([]);
  });

  it('leaves out transfers to an account of yours, whichever way they’re marked', () => {
    expect(
      findSchedules({
        transactions: dates.map((date) =>
          tx({ date, amount: -2000, fields: { transferAccountId: 'pot' } }),
        ),
        schedules: [],
        today,
      }),
    ).toEqual([]);
    expect(
      findSchedules({
        transactions: dates.map((date) =>
          tx({ date, amount: -2000, fields: { categoryId: TRANSFER_CATEGORY_ID } }),
        ),
        schedules: [],
        today,
      }),
    ).toEqual([]);
    expect(
      findSchedules({
        transactions: dates.map((date) =>
          tx({ date, amount: -2000, fields: { categoryId: SPLIT_CATEGORY_ID } }),
        ),
        schedules: [],
        today,
      }),
    ).toEqual([]);
  });

  it('counts one from today, and expects one until its days of grace are over', () => {
    const monthly = ['2026-10-16', '2026-11-16', today].map((date) => tx({ date, amount: -2000 }));
    expect(findSchedules({ transactions: monthly, schedules: [], today })).toHaveLength(1);

    const found = (on: string) =>
      findSchedules({
        transactions: dates.map((date) => tx({ date, amount: -2000 })),
        schedules: [],
        today: on,
      }).length;
    expect(found('2027-01-12')).toBe(1);
    expect(found('2027-01-13')).toBe(0);
  });

  it('needs most of the gaps to fit', () => {
    const odd = [
      '2026-09-01',
      '2026-09-08',
      '2026-09-20',
      '2026-10-05',
      '2026-11-05',
      '2026-12-05',
    ];
    expect(
      findSchedules({
        transactions: odd.map((date) => tx({ date, amount: -2000 })),
        schedules: [],
        today,
      }),
    ).toEqual([]);
  });

  it('puts the one with more payments first when both came last on a day', () => {
    const more = ['2026-09-05', ...dates].map((date) =>
      tx({ date, amount: -2000, fields: { payee: 'Zoo' } }),
    );
    const fewer = dates.map((date) => tx({ date, amount: -2000 }));
    expect(
      findSchedules({ transactions: [...fewer, ...more], schedules: [], today }).map(
        ({ name }) => name,
      ),
    ).toEqual(['Zoo', 'Gym']);
  });
});

const paidTo = (dates: string[], fieldsAt: (index: number) => Partial<Transaction>) =>
  findSchedules({
    transactions: dates.map((date, index) =>
      tx({ date, payee: 'Cleaner', amount: -900, extra: fieldsAt(index) }),
    ),
    schedules: [],
    today,
  });

const paidOn = (dates: string[], amounts: number[] = []) =>
  paidTo(dates, (index) => ({ amount: -(amounts.at(index) ?? 900) }));

const monthly = ['2026-10-03', '2026-11-03', '2026-12-03'];
const weekly = ['2026-11-13', '2026-11-20', '2026-11-27', '2026-12-04', '2026-12-11'];

const inCategories = (...ids: (string | null)[]) =>
  paidTo(weekly, (index) => ({ categoryId: ids.at(index) ?? null }))[0]?.categoryId;

describe('what a suggested schedule says', () => {
  it('takes the middle amount by size when they vary, and the latest when they hardly do', () => {
    expect(paidOn(monthly, [950, 1080, 1000])).toMatchObject([
      { amount: -1000, fixedAmount: false },
    ]);
    expect(paidOn(monthly, [1000, 1000, 1050])).toMatchObject([
      { amount: -1050, fixedAmount: true },
    ]);
  });

  it('has the category most of the payments with one have', () => {
    expect(inCategories('home', 'bills', 'bills', 'home', 'bills')).toBe('bills');
    expect(inCategories(null, null, null, 'bills', null)).toBe('bills');
    expect(inCategories(null, null, null, null, null)).toBeNull();
  });

  it('shows the last five payments, newest first', () => {
    const dates = ['2026-10-30', '2026-11-06', ...weekly];
    expect(paidOn(dates)[0]).toMatchObject({
      count: 7,
      examples: weekly.toReversed().map((date) => ({ date })),
    });
  });

  it('allows a payment to be a little early or late, and one in four to be missing', () => {
    expect(paidOn(['2026-11-24', '2026-11-29', '2026-12-08', '2026-12-13'])).toMatchObject([
      { frequency: 'weekly' },
    ]);
    expect(
      paidOn(['2026-10-30', '2026-11-20', '2026-11-27', '2026-12-04', '2026-12-11']),
    ).toMatchObject([{ frequency: 'weekly' }]);
    expect(paidOn(['2026-10-09', '2026-10-30', '2026-11-27', '2026-12-04', '2026-12-11'])).toEqual(
      [],
    );
  });
});
