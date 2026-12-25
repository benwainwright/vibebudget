import { describe, expect, it } from 'vitest';
import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, findSchedules, type Transaction } from './index.ts';
import { today } from './testing/fixtures.ts';

describe('finding schedules', () => {
  let made = 0;
  const tx = (date: string, amount: number, fields: Partial<Transaction> = {}): Transaction => ({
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
    const [first, second, third] = dates.map((date) => tx(date, -2000)) as [Transaction, Transaction, Transaction];
    expect(findSchedules([third, first, second], [], today)).toMatchObject([{ firstDate: '2026-10-05', lastDate: '2026-12-05', count: 3 }]);
  });

  it('keeps two subscriptions to one payee apart, however they’re mixed up', () => {
    const mixed = dates.flatMap((date) => [tx(date, -5000), tx(date, -2000)]);
    expect(
      findSchedules(mixed, [], today)
        .map(({ amount }) => amount)
        .sort((a, b) => a - b),
    ).toEqual([-5000, -2000]);
  });

  it('keeps money in and money out apart', () => {
    const back = dates.map((date) => tx(date.replace('-05', '-06'), 2000));
    const out = dates.map((date) => tx(date, -2000));
    expect(findSchedules([...back, ...out], [], today).map(({ key }) => key)).toEqual(['in:gym:monthly:20', 'out:gym:monthly:20']);
    // Two of each is too few, though it's four in all.
    expect(findSchedules([...back.slice(1), ...out.slice(1)], [], today)).toEqual([]);
  });

  it('leaves out transfers to an account of yours, whichever way they’re marked', () => {
    expect(
      findSchedules(
        dates.map((date) => tx(date, -2000, { transferAccountId: 'pot' })),
        [],
        today,
      ),
    ).toEqual([]);
    expect(
      findSchedules(
        dates.map((date) => tx(date, -2000, { categoryId: TRANSFER_CATEGORY_ID })),
        [],
        today,
      ),
    ).toEqual([]);
    expect(
      findSchedules(
        dates.map((date) => tx(date, -2000, { categoryId: SPLIT_CATEGORY_ID })),
        [],
        today,
      ),
    ).toEqual([]);
  });

  it('counts one from today, and expects one until its days of grace are over', () => {
    const monthly = ['2026-10-16', '2026-11-16', today].map((date) => tx(date, -2000));
    expect(findSchedules(monthly, [], today)).toHaveLength(1);
    // The next was due on 5 January.
    const found = (on: string) =>
      findSchedules(
        dates.map((date) => tx(date, -2000)),
        [],
        on,
      ).length;
    expect(found('2027-01-12')).toBe(1);
    expect(found('2027-01-13')).toBe(0);
  });

  it('needs most of the gaps to fit', () => {
    const odd = ['2026-09-01', '2026-09-08', '2026-09-20', '2026-10-05', '2026-11-05', '2026-12-05'];
    expect(
      findSchedules(
        odd.map((date) => tx(date, -2000)),
        [],
        today,
      ),
    ).toEqual([]);
  });

  it('puts the one with more payments first when both came last on a day', () => {
    const more = ['2026-09-05', ...dates].map((date) => tx(date, -2000, { payee: 'Zoo' }));
    const fewer = dates.map((date) => tx(date, -2000));
    expect(findSchedules([...fewer, ...more], [], today).map(({ name }) => name)).toEqual(['Zoo', 'Gym']);
  });
});
