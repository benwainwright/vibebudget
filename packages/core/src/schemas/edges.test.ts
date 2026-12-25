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
} from '../index.ts';
import { today } from '../test/fixtures.ts';

const canRead = (schema: { safeParse: (value: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

const parts = (...amounts: number[]) => amounts.map((amount) => ({ categoryId: 'food', amount }));

const isReportAccepted = (from: string, to: string) => canRead(reportQuerySchema, { from, to });

const isUpcomingAccepted = (from: string, to: string) => canRead(upcomingQuerySchema, { from, to });

const isSplitAccepted = (...amounts: number[]) => canRead(splitsSchema, { splits: parts(...amounts) });

describe('what the API takes', () => {
  it('limits a page to 1 to 500', () => {
    expect(['0', '1', '500', '501'].map((limit) => canRead(transactionQuerySchema, { limit }))).toEqual([false, true, true, false]);
  });

  it('wants days in order, and no more than it can cover', () => {
    expect([isReportAccepted('2026-12-01', '2026-12-01'), isReportAccepted('2026-12-02', '2026-12-01')]).toEqual([true, false]);
    expect([isReportAccepted('2022-01', '2026-12'), isReportAccepted('2021-12', '2026-12')]).toEqual([true, false]);
    expect([isUpcomingAccepted('2026-12-02', '2026-12-02'), isUpcomingAccepted('2026-12-02', '2026-12-01')]).toEqual([true, false]);

    expect(['2030-12-31', '2031-01-01'].map((to) => isUpcomingAccepted('2026-01-01', to))).toEqual([true, false]);
    expect(
      [{}, { from: today, to: today }, { from: today }, { to: today }, { from: today, to: '2026-12-15' }].map((days) =>
        canRead(forecastQuerySchema, days),
      ),
    ).toEqual([true, true, false, false, false]);
  });

  it('reads “no category” in a report’s activity', () => {
    const parsed = reportActivityQuerySchema.parse({ from: '2026-12', to: '2026-12', kind: 'spending', categories: 'food,none' });
    expect(parsed.categories).toEqual(['food', null]);
  });

  it('wants both ends of a place in the history, or neither', () => {
    const before = '2026-12-01T00:00:00.000Z';
    expect([{}, { before, beforeId: 'x' }, { before }, { beforeId: 'x' }].map((query) => canRead(historyQuerySchema, query))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('wants parts that add up, and never just one', () => {
    const entry = { accountId: 'a', date: today, amount: -300, payee: 'Shop' };
    const isHandEntryAccepted = (...amounts: number[]) => canRead(handEntrySchema, { ...entry, splits: parts(...amounts) });
    expect([isHandEntryAccepted(), isHandEntryAccepted(-100, -200), isHandEntryAccepted(-100, -100), isHandEntryAccepted(-300)]).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect([isSplitAccepted(), isSplitAccepted(-300), isSplitAccepted(-100, -200)]).toEqual([true, false, true]);
  });

  it('doesn’t take a transfer for a schedule', () => {
    const bill = { name: 'Bill', frequency: 'monthly', query: 'payee = x', amount: -100, anchorDate: today };
    expect([null, 'food', TRANSFER_CATEGORY_ID].map((categoryId) => canRead(recurringSchema, { ...bill, categoryId }))).toEqual([
      true,
      true,
      false,
    ]);

    expect([today, '2026-12-17'].map((nextDate) => canRead(recurringSchema, { ...bill, categoryId: null, nextDate }))).toEqual([
      false,
      true,
    ]);
  });

  it('takes the # off the front of a tag only', () => {
    expect(normaliseTag(' ##Holiday#2026 ')).toBe('holiday#2026');
  });
});

const isChangeAccepted = (...amounts: number[]) =>
  canRead(paymentChangeSchema, {
    date: today,
    amount: amounts.reduce((total, amount) => total + amount, 0),
    splits: amounts.map((amount) => ({ categoryId: 'fun', amount })),
  });

const isPendingChangeAccepted = (categoryId: string | null, transferAccountId: string | null) =>
  canRead(pendingCategorySchema, { categoryId, transferAccountId });

describe('what the API takes for schedules and pending payments', () => {
  it('wants each part of a payment to be something, going its way', () => {
    expect([
      isChangeAccepted(-100, -200),
      isChangeAccepted(100, 200),
      isChangeAccepted(-100, 0),
      isChangeAccepted(100, 0),
      isChangeAccepted(-300, 100),
      isChangeAccepted(300, -100),
    ]).toEqual([true, true, false, false, false, false]);
  });

  it('wants the transfer category with an account, and only then', () => {
    expect([
      isPendingChangeAccepted(null, null),
      isPendingChangeAccepted('fun', null),
      isPendingChangeAccepted(TRANSFER_CATEGORY_ID, 'pot'),
      isPendingChangeAccepted('fun', 'pot'),
      isPendingChangeAccepted(null, 'pot'),
    ]).toEqual([true, true, true, false, false]);
  });

  it('reads how often something repeats whole', () => {
    const isFrequencyAccepted = (frequency: string) => canRead(updateRecurringSchema, { frequency });
    expect([
      isFrequencyAccepted('every 6 weeks'),
      isFrequencyAccepted('every 6 weeks more'),
      isFrequencyAccepted('not every 6 weeks'),
      isFrequencyAccepted('every 0 weeks'),
    ]).toEqual([true, false, false, false]);

    expect([
      canRead(updateRecurringSchema, { frequency: 'once' }),
      canRead(updateRecurringSchema, { frequency: 'once', anchorDate: today }),
    ]).toEqual([false, true]);
  });
});
