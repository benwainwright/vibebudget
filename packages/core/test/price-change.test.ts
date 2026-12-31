import { describe, expect, it } from 'bun:test';
import {
  buildPriceKey,
  computeYearlyAmount,
  coverAmount,
  findPriceRise,
  findUnrecognisedRise,
  type Frequency,
  type Matchable as UnlinkedPayment,
  type RecurringTransaction,
} from '#src/index.ts';
import { simpleSchedule } from './support/fixtures.ts';

const netflix = (extra: Partial<RecurringTransaction> = {}): RecurringTransaction => simpleSchedule('netflix', { amount: -1099, ...extra });

const paid = (...amounts: number[]) => amounts.map((amount, index) => ({ date: `2026-${String(12 - index).padStart(2, '0')}-03`, amount }));

describe('what a payment comes to in a year', () => {
  it.each<[Frequency, number]>([
    ['weekly', -5200],
    ['fortnightly', -2600],
    ['monthly', -1200],
    ['quarterly', -400],
    ['yearly', -100],
    ['every 10 days', -3650],
    ['every 2 years', -50],
    ['once', 0],
  ])('counts one paid %s', (frequency, yearly) => {
    expect(computeYearlyAmount({ amount: -100, frequency })).toBe(yearly);
  });
});

describe('a price rise', () => {
  it('is a payment above the scheduled amount, after ones that matched it', () => {
    expect(findPriceRise(netflix(), paid(-1299, -1099, -1099))).toEqual({
      was: -1099,
      now: -1299,
      since: '2026-12-03',
      yearly: 2400,
    });
  });

  it('dates from the first payment at the new price', () => {
    expect(findPriceRise(netflix(), paid(-1299, -1299, -1099))?.since).toBe('2026-11-03');
  });

  it.each([
    { when: 'nothing has been paid', schedule: netflix(), seen: paid() },
    { when: 'only the new price has been seen', schedule: netflix(), seen: paid(-1299) },
    { when: 'the price is the same', schedule: netflix(), seen: paid(-1099, -1099) },
    { when: 'the price fell', schedule: netflix(), seen: paid(-899, -1099) },
    { when: 'the amount goes up and down', schedule: netflix(), seen: paid(-1299, -1099, -1150) },
    { when: 'no amount is scheduled', schedule: netflix({ amount: null }), seen: paid(-1299, -1099) },
    { when: 'money comes in', schedule: netflix({ amount: 1099 }), seen: paid(1299, 1099) },
    { when: 'it’s paid once', schedule: netflix({ frequency: 'once' }), seen: paid(-1299, -1099) },
    {
      when: 'the payment was changed to that amount',
      schedule: netflix({ changes: [{ due: '2026-12-03', date: '2026-12-03', amount: -1299, splits: [] }] }),
      seen: paid(-1299, -1099),
    },
  ])('isn’t found when $when', ({ schedule, seen }) => {
    expect(findPriceRise(schedule, seen)).toBeNull();
  });

  it('is known by its schedule and its new price', () => {
    expect(buildPriceKey('netflix', -1299)).toBe('price:netflix:-1299');
  });
});

const payment = (extra: Partial<UnlinkedPayment> = {}): UnlinkedPayment => ({
  accountId: 'current',
  date: '2026-12-04',
  amount: -1299,
  payee: 'Netflix',
  memo: '',
  ...extra,
});

describe('a payment too dear to be recognised', () => {
  const bounded = 'payee ~~ Netflix and direction = out and amount >= 9.89 and amount <= 12.09';
  const schedule = netflix({ query: bounded, anchorDate: '2026-10-03' });
  const find = (unlinked: UnlinkedPayment[], extra: Partial<Parameters<typeof findUnrecognisedRise>[0]> = {}) =>
    findUnrecognisedRise({ schedule, paid: ['2026-11-03', '2026-10-03'], unlinked, today: '2026-12-14', ...extra });

  it('is taken for a price rise when that payment is due and nothing else has paid it', () => {
    expect(find([payment()])).toEqual({ was: -1099, now: -1299, since: '2026-12-04', yearly: 2400 });
  });

  it.each([
    { when: 'it’s from someone else', unlinked: payment({ payee: 'Bakery' }) },
    { when: 'it’s far dearer', unlinked: payment({ amount: -1700 }) },
    { when: 'it’s cheaper', unlinked: payment({ amount: -500 }) },
    { when: 'it’s nowhere near the day it’s due', unlinked: payment({ date: '2026-12-13' }) },
  ])('isn’t when $when', ({ unlinked }) => {
    expect(find([unlinked])).toBeNull();
  });

  it('isn’t when the payment has already been made, or has never been seen', () => {
    expect(find([payment()], { paid: ['2026-12-03', '2026-11-03'] })).toBeNull();
    expect(find([payment()], { paid: [] })).toBeNull();
  });

  it('isn’t when no amount is scheduled, money comes in, or any amount would do', () => {
    expect(find([payment()], { schedule: { ...schedule, amount: null } })).toBeNull();
    expect(find([payment()], { schedule: { ...schedule, amount: 1099 } })).toBeNull();
    expect(find([payment()], { schedule: { ...schedule, query: 'payee ~~ Netflix' } })).toBeNull();
  });
});

describe('recognising payments at a new price', () => {
  it('widens the amounts a query looks for', () => {
    expect(coverAmount('payee ~~ Netflix and direction = out and amount >= 9.89 and amount <= 12.09', -1299)).toBe(
      'payee ~~ Netflix and direction = out and amount >= 9.89 and amount <= 14.29',
    );
  });

  it.each(['payee ~~ Netflix', 'payee ~~ Netflix and amount <= 20.00'])('leaves %s alone', (query) => {
    expect(coverAmount(query, -1299)).toBe(query);
  });
});
