import { describe, expect, it } from 'vitest';
import {
  paymentChangeSchema,
  pendingCategorySchema,
  updateRecurringSchema,
  TRANSFER_CATEGORY_ID,
  forecastQuerySchema,
  handEntrySchema,
  historyQuerySchema,
  normaliseTag,
  reportActivityQuerySchema,
  reportQuerySchema,
  recurringSchema,
  splitsSchema,
  transactionQuerySchema,
  upcomingQuerySchema,
} from './index.ts';
import { today } from './testing/fixtures.ts';

describe('what the API takes', () => {
  const reads = (schema: { safeParse: (value: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

  it('limits a page to 1 to 500', () => {
    expect(['0', '1', '500', '501'].map((limit) => reads(transactionQuerySchema, { limit }))).toEqual([false, true, true, false]);
  });

  it('wants days in order, and no more than it can cover', () => {
    const report = (from: string, to: string) => reads(reportQuerySchema, { from, to });
    expect([report('2026-12-01', '2026-12-01'), report('2026-12-02', '2026-12-01')]).toEqual([true, false]);
    expect([report('2022-01', '2026-12'), report('2021-12', '2026-12')]).toEqual([true, false]);
    const upcoming = (from: string, to: string) => reads(upcomingQuerySchema, { from, to });
    expect([upcoming('2026-12-02', '2026-12-02'), upcoming('2026-12-02', '2026-12-01')]).toEqual([true, false]);
    // Sixty months to the day is one day too many.
    expect(['2030-12-31', '2031-01-01'].map((to) => upcoming('2026-01-01', to))).toEqual([true, false]);
    expect(
      [{}, { from: today, to: today }, { from: today }, { to: today }, { from: today, to: '2026-12-15' }].map((days) =>
        reads(forecastQuerySchema, days),
      ),
    ).toEqual([true, true, false, false, false]);
  });

  it('reads “no category” in a report’s activity', () => {
    const parsed = reportActivityQuerySchema.parse({ from: '2026-12', to: '2026-12', kind: 'spending', categories: 'food,none' });
    expect(parsed.categories).toEqual(['food', null]);
  });

  it('wants both ends of a place in the history, or neither', () => {
    const before = '2026-12-01T00:00:00.000Z';
    expect([{}, { before, beforeId: 'x' }, { before }, { beforeId: 'x' }].map((query) => reads(historyQuerySchema, query))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('wants parts that add up, and never just one', () => {
    const entry = { accountId: 'a', date: today, amount: -300, payee: 'Shop' };
    const parts = (...amounts: number[]) => amounts.map((amount) => ({ categoryId: 'food', amount }));
    const typed = (...amounts: number[]) => reads(handEntrySchema, { ...entry, splits: parts(...amounts) });
    expect([typed(), typed(-100, -200), typed(-100, -100), typed(-300)]).toEqual([true, true, false, false]);
    const split = (...amounts: number[]) => reads(splitsSchema, { splits: parts(...amounts) });
    expect([split(), split(-300), split(-100, -200)]).toEqual([true, false, true]);
  });

  it('doesn’t take a transfer for a schedule', () => {
    const bill = { name: 'Bill', frequency: 'monthly', query: 'payee = x', amount: -100, anchorDate: today };
    expect([null, 'food', TRANSFER_CATEGORY_ID].map((categoryId) => reads(recurringSchema, { ...bill, categoryId }))).toEqual([
      true,
      true,
      false,
    ]);
    // The payment after the first comes after it.
    expect([today, '2026-12-17'].map((nextDate) => reads(recurringSchema, { ...bill, categoryId: null, nextDate }))).toEqual([false, true]);
  });

  it('takes the # off the front of a tag only', () => {
    expect(normaliseTag(' ##Holiday#2026 ')).toBe('holiday#2026');
  });
});

describe('what the API takes for schedules and pending payments', () => {
  const reads = (schema: { safeParse: (value: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

  it('wants each part of a payment to be something, going its way', () => {
    const change = (...amounts: number[]) =>
      reads(paymentChangeSchema, {
        date: today,
        amount: amounts.reduce((total, amount) => total + amount, 0),
        splits: amounts.map((amount) => ({ categoryId: 'fun', amount })),
      });
    expect([change(-100, -200), change(100, 200), change(-100, 0), change(100, 0), change(-300, 100), change(300, -100)]).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it('wants the transfer category with an account, and only then', () => {
    const pending = (categoryId: string | null, transferAccountId: string | null) =>
      reads(pendingCategorySchema, { categoryId, transferAccountId });
    expect([
      pending(null, null),
      pending('fun', null),
      pending(TRANSFER_CATEGORY_ID, 'pot'),
      pending('fun', 'pot'),
      pending(null, 'pot'),
    ]).toEqual([true, true, true, false, false]);
  });

  it('reads how often something repeats whole', () => {
    const often = (frequency: string) => reads(updateRecurringSchema, { frequency });
    expect([often('every 6 weeks'), often('every 6 weeks more'), often('not every 6 weeks'), often('every 0 weeks')]).toEqual([
      true,
      false,
      false,
      false,
    ]);
    // Once needs its date.
    expect([
      reads(updateRecurringSchema, { frequency: 'once' }),
      reads(updateRecurringSchema, { frequency: 'once', anchorDate: today }),
    ]).toEqual([false, true]);
  });
});
