import { describe, expect, it } from 'vitest';
import { findSchedules, payeeKey, type RecurringTransaction, type Transaction } from './index.ts';

let next = 0;
const tx = (date: string, payee: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${String(next++)}`,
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

const today = '2026-12-16';

describe('finding schedules', () => {
  it('ignores card numbers, case and punctuation in payees', () => {
    expect(payeeKey('NETFLIX.COM 1234*AB')).toBe('netflix com ab');
  });

  it('spots a monthly payment of about the same amount, with its category and next date', () => {
    const netflix = ['2026-09-03', '2026-10-03', '2026-11-04', '2026-12-03'].map((date) =>
      tx(date, 'NETFLIX.COM 1234', -1099, { categoryId: date === '2026-09-03' ? null : date === '2026-10-03' ? 'films' : 'fun' }),
    );
    const [found, ...rest] = findSchedules(netflix, [], today);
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
      query: 'payee ~~ "NETFLIX.COM 1234" and direction = out and amount >= 9.89 and amount <= 12.09',
    });
    expect(found?.examples.map((example) => example.date)).toEqual(['2026-12-03', '2026-11-04', '2026-10-03', '2026-09-03']);
  });

  it('tells apart two series from one payee, and allows one late payment', () => {
    const apple = [
      ...['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-24', '2026-11-01', '2026-11-05'].map((date) => tx(date, 'Apple', -99)),
      ...['2026-11-12', '2026-11-19', '2026-11-26', '2026-12-03', '2026-12-10'].map((date) => tx(date, 'Apple', -99)),
      ...['2026-06-20', '2026-09-20', '2026-12-14'].map((date) => tx(date, 'Apple', -2999)),
    ];
    const found = findSchedules(apple, [], today);
    expect(found.map((suggestion) => [suggestion.frequency, suggestion.amount, suggestion.count])).toEqual([
      ['quarterly', -2999, 3],
      ['weekly', -99, 8],
    ]);
  });

  it('keeps money in from a payee apart from money out to them', () => {
    const rent = ['2026-10-01', '2026-11-01', '2026-12-01'].map((date) => tx(date, 'Flatmate', 40000));
    const bills = ['2026-10-10', '2026-11-10', '2026-12-10'].map((date) => tx(date, 'Flatmate', -40000));
    expect(findSchedules([...rent, ...bills], [], today).map(({ key, amount, count }) => [key, amount, count])).toEqual([
      ['out:flatmate:monthly:400', -40000, 3],
      ['in:flatmate:monthly:400', 40000, 3],
    ]);
  });

  it('spots a bill whose amount changes, and income', () => {
    const power = ['2026-08-15', '2026-09-15', '2026-10-15', '2026-11-16'].map((date, index) => tx(date, 'Octopus', -4000 - index * 1500));
    const pay = ['2026-11-07', '2026-11-21', '2026-12-05'].map((date) => tx(date, 'Employer', 150000, { categoryId: 'income' }));
    const found = findSchedules([...power, ...pay], [], today);
    expect(found.map((suggestion) => [suggestion.key, suggestion.amount, suggestion.fixedAmount])).toEqual([
      ['in:employer:fortnightly:1500', 150000, true],
      ['out:octopus:monthly:varies', -5500, false],
    ]);
  });

  it('leaves out irregular, stopped, scheduled, dismissed and other payments', () => {
    const regular = (payee: string, extra: Partial<Transaction> = {}) =>
      ['2026-10-01', '2026-11-01', '2026-12-01'].map((date) => tx(date, payee, -500, extra));
    const transactions = [
      ...['2026-11-02', '2026-11-03', '2026-11-20', '2026-12-12'].map((date) => tx(date, 'Coffee', -350)),
      ...['2026-05-01', '2026-06-01', '2026-07-01'].map((date) => tx(date, 'Old gym', -3000)),
      ...['2026-11-01', '2026-12-01'].map((date) => tx(date, 'Too few', -500)),
      ...regular('Linked', { recurringId: 's' }),
      ...regular('Savings', { transferAccountId: 'other', categoryId: 'transfer' }),
      ...regular('Shop', { categoryId: 'split' }),
      ...regular('1234'),
      ...regular('Free').map((transaction) => ({ ...transaction, amount: 0 })),
      ...regular('Future').map((transaction) => ({ ...transaction, date: transaction.date.replace('2026', '2027') })),
      ...regular('Covered'),
      ...regular('Dismissed'),
    ];
    const covered = schedule('payee = Covered');
    expect(findSchedules(transactions, [covered], today, ['out:dismissed:monthly:5'])).toEqual([]);
    expect(findSchedules(transactions, [], today).map((suggestion) => suggestion.name)).toEqual(['Covered', 'Dismissed']);
  });
});
