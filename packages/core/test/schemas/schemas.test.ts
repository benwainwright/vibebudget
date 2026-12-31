import { describe, expect, it } from 'bun:test';
import {
  EMPTY_OVERLAY,
  forecastQuerySchema,
  handEntrySchema,
  historyQuerySchema,
  normaliseTag,
  type PaymentChange,
  paymentChangeSchema,
  potSettingsSchema,
  recurringSchema,
  reportActivityQuerySchema,
  reportQuerySchema,
  RULE_DOES_NOTHING,
  ruleSchema,
  scenarioOverlaySchema,
  splitsSchema,
  transactionQuerySchema,
  TRANSFER_CATEGORY_ID,
  upcomingQuerySchema,
  assignSchema,
  updateAccountSchema,
  updateGroupSchema,
  updateCategorySchema,
} from '#src/index.ts';
import { newAccountSchema, startBankLinkSchema } from '#src/schemas/accounts.ts';
import { moveMoneySchema } from '#src/schemas/categories.ts';
import { isoDateSchema, monthSchema } from '#src/schemas/fields.ts';
import { reviewChangesSchema } from '#src/schemas/review.ts';
import { updateRuleSchema } from '#src/schemas/rules.ts';
import { updateRecurringSchema } from '#src/schemas/schedules.ts';
import { targetSchema } from '#src/schemas/targets.ts';
import { newTransactionSchema } from '#src/schemas/transactions.ts';
import { today } from '#test/support/fixtures.ts';

const isAccepted = (target: Record<string, unknown>) => targetSchema.safeParse({ amount: 1000, ...target }).success;

const isTaken = (currency: string) => newAccountSchema.safeParse({ name: 'Joint', type: 'current', currency }).success;

const isReviewed = (...amounts: number[]) =>
  reviewChangesSchema.safeParse({ month: '2026-12', changes: amounts.map((amount) => ({ categoryId: 'fun', amount })) }).success;

describe('schemas', () => {
  it('validates months and dates', () => {
    expect(monthSchema.safeParse('2026-12').success).toBe(true);
    expect(monthSchema.safeParse('2026-1').success).toBe(false);
    expect(isoDateSchema.safeParse('2026-12-01').success).toBe(true);
    expect(isoDateSchema.safeParse('01/12/2026').success).toBe(false);
  });

  it('applies account defaults', () => {
    expect(newAccountSchema.parse({ name: ' Joint ', type: 'current' })).toEqual({
      name: 'Joint',
      type: 'current',
      onBudget: true,
      currency: 'GBP',
      startingBalance: 0,
      withdrawalsFrom: null,
    });
  });

  it('wants a currency code, not just three characters', () => {
    expect(['EUR', '123', 'eur', 'EURO'].map((currency) => isTaken(currency))).toEqual([true, false, false, false]);
  });

  it('never takes less than nothing for a target, or for what to keep in an account', () => {
    expect([0, -1].map((amount) => isAccepted({ amount }))).toEqual([true, false]);
    expect([0, -1].map((keepInAccount) => potSettingsSchema.safeParse({ keepInAccount }).success)).toEqual([true, false]);
    expect([isReviewed(0), isReviewed(-1)]).toEqual([true, false]);
    expect(isReviewed(100, 200)).toBe(false);
  });

  it('leaves out of changes what was left out', () => {
    expect(updateRuleSchema.parse({ name: 'Shop' })).toEqual({ name: 'Shop' });
    expect(updateRecurringSchema.parse({ name: 'Rent' })).toEqual({ name: 'Rent' });
  });

  it('applies transaction defaults', () => {
    expect(newTransactionSchema.parse({ accountId: 'a', date: '2026-12-01', amount: -100 })).toEqual({
      accountId: 'a',
      date: '2026-12-01',
      amount: -100,
      payee: '',
      memo: '',
      note: '',
      tags: [],
      categoryId: null,
      transferAccountId: null,
    });
    expect(newTransactionSchema.safeParse({ accountId: 'a', date: '2026-12-01', amount: 1.5 }).success).toBe(false);
  });

  it('wants to know when a target is due, but for a monthly one or one being removed', () => {
    expect(isAccepted({})).toBe(true);
    expect(isAccepted({ repeat: false })).toBe(false);
    for (const kind of ['weekly', 'yearly', 'custom']) {
      expect(isAccepted({ kind })).toBe(false);
      expect(isAccepted({ kind, dueDate: '2026-12-25' })).toBe(true);
      expect(isAccepted({ kind, amount: null })).toBe(true);
    }
  });

  it('rejects moving money to the same category', () => {
    expect(moveMoneySchema.safeParse({ fromCategoryId: 'a', toCategoryId: 'a', amount: 1 }).success).toBe(false);
    expect(moveMoneySchema.safeParse({ fromCategoryId: 'a', toCategoryId: 'b', amount: 0 }).success).toBe(false);
    expect(moveMoneySchema.safeParse({ fromCategoryId: 'a', toCategoryId: 'b', amount: 1 }).success).toBe(true);
  });

  it('requires a URL redirect origin for bank links', () => {
    expect(startBankLinkSchema.safeParse({ redirectOrigin: 'nope' }).success).toBe(false);
    expect(startBankLinkSchema.safeParse({ redirectOrigin: 'http://localhost:5173' }).success).toBe(true);
  });
});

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

describe('what the API takes for schedules', () => {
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

const problem = (fields: Partial<PaymentChange>) => paymentChangeSchema.safeParse({ ...change(), ...fields }).error?.issues[0]?.message;

const incomeParts = (...amounts: number[]) => amounts.map((amount) => ({ categoryId: 'income', amount }));

describe('paymentChangeSchema', () => {
  it('wants parts that add up, all going the same way, and none a transfer', () => {
    expect(problem({})).toBeUndefined();
    expect(problem({ amount: null, splits: [] })).toBeUndefined();
    expect(problem({ amount: null, splits: incomeParts(440_000, 100_000) })).toBe('The parts must add up to the amount');
    expect(problem({ amount: 1 })).toBe('The parts must add up to the amount');
    expect(problem({ amount: null })).toBe('The parts must add up to the amount');
    expect(problem({ splits: [{ categoryId: 'income', amount: 440_000 }] })).toBe('Split across at least two categories');
    expect(problem({ splits: incomeParts(540_000, -100_000) })).toMatch(/^Each part needs an amount/);
    expect(problem({ splits: incomeParts(440_000, 0) })).toMatch(/^Each part needs an amount/);
    expect(problem({ splits: [...parts(300_000), { categoryId: 'transfer', amount: 140_000 }] })).toMatch(/can’t be a transfer$/);
  });
});

const parse = (fields: Record<string, unknown>) =>
  scenarioOverlaySchema.safeParse({
    ...EMPTY_OVERLAY,
    payments: [{ id: 'a', name: 'A', amount: -1, frequency: 'monthly', date: '2027-02-01', ...fields }],
  });

describe('the scenario schema', () => {
  it('fills in what is left out, and refuses a payment of nothing or one that ends before it starts', () => {
    expect(parse({}).data?.payments[0]).toMatchObject({
      until: null,
      categoryId: null,
      isSalary: false,
      fromTarget: false,
      recurringId: null,
    });
    expect(parse({ until: '2027-02-01' }).success).toBe(true);
    expect(parse({ amount: 0 }).success).toBe(false);
    expect(parse({ until: '2027-01-31' }).success).toBe(false);
  });
});

describe('rule and schedule schemas', () => {
  it('needs a rule to do something, and clearing the memo is something', () => {
    expect(ruleSchema.safeParse({ name: 'x', query: 'a' }).error?.issues[0]?.message).toBe(RULE_DOES_NOTHING);
    expect(ruleSchema.parse({ name: 'x', query: 'a', memo: ' Lunch ' })).toMatchObject({ memo: 'Lunch', payee: null, categoryId: null });
    expect(ruleSchema.parse({ name: 'x', query: 'a', memo: '' }).memo).toBe('');
  });

  it('needs a query that reads, and fills in defaults', () => {
    expect(ruleSchema.safeParse({ name: 'x', query: ' ', categoryId: 'c' }).error?.issues[0]?.message).toBe(
      'Enter a query to match transactions with',
    );
    expect(ruleSchema.safeParse({ name: 'x', query: 'amount > lots', categoryId: 'c' }).error?.issues[0]?.message).toBe(
      'Expected an amount for amount, like 12.50',
    );
    expect(ruleSchema.parse({ name: 'x', query: ' account = a ', categoryId: 'c' })).toMatchObject({ enabled: true, query: 'account = a' });
    expect(
      recurringSchema.parse({ name: 'Rent', frequency: 'monthly', query: 'account = a', anchorDate: '2026-12-01' }).categoryId,
    ).toBeNull();
  });
});

const isKept = (amount: number) => assignSchema.safeParse({ amount }).success;

describe('what’s only just enough', () => {
  it('takes a rule that only renames the payee, but no transfer without its account', () => {
    const rule = { name: 'Shop', query: 'tesco' };
    expect(ruleSchema.safeParse({ ...rule, payee: 'Tesco' }).success).toBe(true);
    expect(ruleSchema.safeParse({ ...rule, categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'savings' }).success).toBe(true);
    expect(ruleSchema.safeParse({ ...rule, categoryId: TRANSFER_CATEGORY_ID }).success).toBe(false);
  });

  it('wants a date for a target that doesn’t repeat, monthly or not', () => {
    expect(isAccepted({ kind: 'monthly', repeat: false })).toBe(false);
    expect(isAccepted({ kind: 'monthly', repeat: false, dueDate: '2027-01-31' })).toBe(true);
    expect(isAccepted({ kind: 'custom', repeat: false, dueDate: '2027-01-31' })).toBe(true);
  });

  it('keeps a # inside a tag with none in front', () => {
    expect(normaliseTag('c#')).toBe('c#');
  });

  it('takes the # off a tag with a space after it', () => {
    expect(normaliseTag(' # Holiday')).toBe('holiday');
  });

  it('wants a date for a target that only comes round every few months', () => {
    expect(isAccepted({ kind: 'monthly', every: 3 })).toBe(false);
    expect(isAccepted({ kind: 'monthly', unit: 'year' })).toBe(false);
    expect(isAccepted({ kind: 'monthly', every: 3, dueDate: '2027-01-31' })).toBe(true);
    expect(isAccepted({ kind: 'monthly', every: 3, amount: null })).toBe(true);
    expect(isAccepted({ kind: 'monthly', every: 2, unit: 'week' })).toBe(true);
  });

  it('turns away amounts too big to keep', () => {
    const most = 2_147_483_647;
    expect([most, -most].map((amount) => isKept(amount))).toEqual([true, true]);
    expect([most + 1, -most - 1].map((amount) => isKept(amount))).toEqual([false, false]);
  });

  it('turns away changes that change nothing', () => {
    const schemas = [updateAccountSchema, updateGroupSchema, updateCategorySchema, updateRuleSchema, updateRecurringSchema];
    for (const schema of schemas) {
      expect(schema.safeParse({}).error?.issues).toMatchObject([{ message: 'Say what to change' }]);
      expect(schema.safeParse({ name: 'Rent' }).success).toBe(true);
    }
  });
});
