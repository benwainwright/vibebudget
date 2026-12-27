import {
  type Account,
  type Category,
  INCOME_CATEGORY_ID,
  type Rule,
  type Transaction,
  TRANSFER_CATEGORY_ID,
} from '@budget/core';
import { describe, expect, it } from 'vitest';
import {
  changeOf,
  changeSums,
} from '#src/components/domain/payments/ChangePayment/ChangeForm/change-sums.ts';
import { isChanged } from '#src/components/domain/payments/ChangePayment/ChangeForm/is-changed.ts';
import { tidyTags } from '#src/components/domain/transactions/EditTransactionForm/tidy-tags.ts';
import { transactionChanges } from '#src/components/domain/transactions/EditTransactionForm/transaction-changes.ts';
import { readSchedule } from '#src/components/domain/payments/RecurringForm/read-schedule.ts';
import { blankSchedule } from '#src/components/domain/payments/RecurringForm/recurring-input.ts';
import { readRule } from '#src/components/domain/rules/RuleForm/read-rule.ts';
import { startOf } from '#src/components/domain/rules/RuleForm/start-of.ts';
import { scheduleFromSuggestion } from '#src/components/domain/payments/ScheduleSuggestions/schedule-from-suggestion.ts';
import {
  areWithoutProblems,
  partOf,
  partProblems,
  restOf,
  splitsFrom,
  startSplit,
  withAnotherPart,
  type Part,
} from '#src/components/domain/transactions/SplitParts/parts.ts';
import { modeOptions } from '#src/components/domain/targets/TargetEditor/TargetForm/mode-options.ts';
import { readTarget } from '#src/components/domain/targets/TargetEditor/TargetForm/read-target.ts';
import { findProblems } from '#src/pages/AddTransactionPage/HandEntryForm/find-problems.ts';
import { positiveAmount } from '#src/lib/positive-amount.ts';
import { savedText } from '#src/pages/AddTransactionPage/HandEntryForm/saved-text.ts';
import { findProblems as findPaymentProblems } from '#src/pages/ForecastPage/ScenarioPaymentForm/find-problems.ts';

type ScheduleFields = Parameters<typeof readSchedule>[0];

const schedule = (fields: Partial<ScheduleFields>) =>
  readSchedule({
    name: 'Rent',
    frequency: 'monthly',
    categoryId: null,
    query: ' payee = Landlord ',
    anchorDate: '2026-12-01',
    nextShown: '2027-01-01',
    followsOn: '2027-01-01',
    direction: 'outflow',
    isSalary: false,
    amountText: '500',
    ...fields,
  } as ScheduleFields);

const isSuggestedSalary = (amount: number, categoryId: string) =>
  scheduleFromSuggestion({ amount, categoryId } as Parameters<typeof scheduleFromSuggestion>[0])
    .isSalary;

describe('reading the scheduled payment form', () => {
  it('takes the amount as money out or in, whatever sign it’s typed with', () => {
    expect(schedule({})).toMatchObject({
      schedule: { amount: -50_000, query: 'payee = Landlord', nextDate: null },
    });
    expect(schedule({ amountText: '-500' })).toMatchObject({ schedule: { amount: -50_000 } });
    expect(schedule({ amountText: '-500', direction: 'inflow' })).toMatchObject({
      schedule: { amount: 50_000 },
    });
    expect(schedule({ amountText: '  ' })).toMatchObject({ schedule: { amount: null } });
    expect(schedule({ amountText: 'lots' })).toHaveProperty(
      'problems.amount',
      'Enter an amount, like 12.50',
    );
  });

  it('keeps the next date only when it’s been changed', () => {
    expect(schedule({ nextShown: '2027-01-05' })).toMatchObject({
      schedule: { nextDate: '2027-01-05' },
    });
  });

  it('is a salary only for money in', () => {
    expect(schedule({ isSalary: true })).toMatchObject({ schedule: { isSalary: false } });
    expect(schedule({ isSalary: true, direction: 'inflow' })).toMatchObject({
      schedule: { isSalary: true },
    });
    expect(schedule({ direction: 'inflow' })).toMatchObject({ schedule: { isSalary: false } });
    expect(blankSchedule()).toHaveProperty('isSalary', false);
    expect(isSuggestedSalary(100, INCOME_CATEGORY_ID)).toBe(true);
    expect(isSuggestedSalary(-100, INCOME_CATEGORY_ID)).toBe(false);
    expect(isSuggestedSalary(100, 'food')).toBe(false);
  });
});

const part = (fields: Partial<Part> = {}): Part => ({
  choice: 'food',
  amount: '10',
  payee: '',
  ...fields,
});
const REST = part({ choice: 'rent', amount: '' });

const payment = (fields: object = {}) => {
  const all = {
    date: '2026-12-10',
    due: '2026-12-10',
    amountText: '50',
    sign: -1,
    usual: { amount: -5000 },
    parts: [],
    ...fields,
  } as unknown as Parameters<typeof changeOf>[0];
  const sums = changeSums(all);
  const isRight =
    Object.values(sums.found).every((problem) => problem === undefined) &&
    areWithoutProblems(sums.foundInParts);
  return { sums, isRight, change: () => changeOf(all, sums.size) };
};

describe('changing one payment', () => {
  it('changes nothing when it’s as usual', () => {
    expect(payment()).toMatchObject({ isRight: true, sums: { size: 5000, onTop: null } });
    expect(payment().change()).toBeNull();
    expect(payment({ date: '2026-12-11' }).change()).toEqual({
      date: '2026-12-11',
      amount: -5000,
      splits: [],
    });
    expect(payment({ amountText: '60' }).change()).toEqual({
      date: '2026-12-10',
      amount: -6000,
      splits: [],
    });
    expect(payment({ amountText: ' ' })).toMatchObject({ isRight: true, sums: { size: null } });
  });

  it('shares it out when the parts fit, naming the part that takes the rest first', () => {
    const split = payment({ parts: [part(), REST] });
    expect(split).toMatchObject({ isRight: true, sums: { onTop: 6000 } });
    expect(split.change()).toEqual({
      date: '2026-12-10',
      amount: -5000,
      splits: [
        { categoryId: 'rent', amount: -4000 },
        { categoryId: 'food', amount: -1000 },
      ],
    });
    expect(payment({ parts: [part(), REST], amountText: '60' }).sums.onTop).toBeNull();
    expect(payment({ parts: [part(), REST], usual: { amount: null } }).sums.onTop).toBeNull();
    expect(payment({ parts: [part({ amount: '' }), REST] }).sums.onTop).toBeNull();
  });

  it('says what’s missing', () => {
    expect(payment({ date: '' }).sums.found).toEqual({ date: 'Choose a date', amount: undefined });
    expect(payment({ amountText: 'lots' }).sums.found.amount).toBe('Enter an amount, like 12.50');
    expect(payment({ amountText: '', parts: [part(), REST] }).sums.found.amount).toBe(
      'Enter the whole amount to split it',
    );
    expect(payment({ parts: [part({ amount: '50' }), REST] }).isRight).toBe(false);
  });

  it('counts as changed by its date, amount or parts', () => {
    const usual = {
      date: '2026-12-10',
      due: '2026-12-10',
      amount: -100,
      usual: { amount: -100 },
      splits: [],
    };
    const hasChanged = (fields: object) =>
      isChanged({ ...usual, ...fields } as unknown as Parameters<typeof isChanged>[0]);
    expect(hasChanged({})).toBe(false);
    expect(hasChanged({ date: '2026-12-11' })).toBe(true);
    expect(hasChanged({ amount: -200 })).toBe(true);
    expect(hasChanged({ splits: [{}] })).toBe(true);
  });
});

const transaction = (fields: Partial<Transaction> = {}) =>
  ({
    categoryId: 'food',
    transferAccountId: null,
    amount: -1000,
    splits: [],
    ...fields,
  }) as Transaction;

const edited = (fields: object, was = transaction()) =>
  transactionChanges({
    transaction: was,
    size: 1000,
    fields: {
      date: '2026-12-10',
      payee: ' Shop ',
      memo: ' Memo ',
      note: ' Note ',
      tags: [],
      direction: 'outflow',
      choice: 'food',
      ...fields,
    } as unknown as Parameters<typeof transactionChanges>[0]['fields'],
  });

describe('editing a transaction', () => {
  it('trims what’s typed and leaves the category out unless it’s changed', () => {
    expect(edited({})).toEqual({
      date: '2026-12-10',
      payee: 'Shop',
      memo: 'Memo',
      note: 'Note',
      tags: [],
      amount: -1000,
    });
    expect(edited({ direction: 'inflow', choice: 'fun' })).toMatchObject({
      amount: 1000,
      categoryId: 'fun',
      transferAccountId: null,
    });
  });

  it('leaves out the payee of a transfer', () => {
    const transfer = transaction({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'cash' });
    expect(edited({ choice: `${TRANSFER_CATEGORY_ID}:cash` }, transfer)).not.toHaveProperty(
      'payee',
    );
    expect(edited({ choice: `${TRANSFER_CATEGORY_ID}:cash` })).not.toHaveProperty('payee');
  });

  it('keeps each tag once', () => {
    expect(tidyTags(['Treats', ' treats ', '', 'food'])).toHaveLength(2);
  });
});

describe('splitting an amount', () => {
  it('starts with a blank part, leaving the rest where it was', () => {
    expect(startSplit('food')).toEqual([part({ choice: null, amount: '' }), part({ amount: '' })]);
    expect(withAnotherPart([part(), REST])).toEqual([
      part(),
      part({ choice: null, amount: '' }),
      REST,
    ]);
  });

  it('gives the last part what’s left', () => {
    expect(restOf({ parts: [part(), REST], total: 5000 })).toBe(4000);
    expect(restOf({ parts: [part({ amount: 'lots' }), REST], total: 5000 })).toBe(5000);
    expect(restOf({ parts: [part(), REST], total: null })).toBeNull();
    const parts = [
      part({ payee: ' Ann ' }),
      part({ choice: 'transfer:savings', amount: '5', payee: 'Ann' }),
      REST,
    ];
    expect(splitsFrom({ parts, total: 5000, sign: -1 })).toEqual([
      { categoryId: 'food', transferAccountId: null, amount: -1000, payee: 'Ann' },
      { categoryId: 'transfer', transferAccountId: 'savings', amount: -500, payee: '' },
      { categoryId: 'rent', transferAccountId: null, amount: -3500, payee: '' },
    ]);
  });

  it('reads a part back as it was saved', () => {
    expect(partOf({ categoryId: 'food', amount: -1050 })).toEqual(part({ amount: '10.50' }));
    expect(
      partOf({ categoryId: 'transfer', transferAccountId: 'savings', amount: 5, payee: 'Ann' }),
    ).toEqual({
      choice: 'transfer:savings',
      amount: '0.05',
      payee: 'Ann',
    });
  });

  it('says what each part is missing', () => {
    const none = { category: undefined, amount: undefined };
    expect(partProblems({ parts: [part(), REST], total: 5000 })).toEqual([none, none]);
    expect(partProblems({ parts: [part(), REST], total: null })).toEqual([none, none]);
    expect(
      partProblems({ parts: [part({ choice: null, amount: '' }), REST], total: 5000 }),
    ).toEqual([{ category: 'Choose a category', amount: 'Enter an amount, like 12.50' }, none]);
    const tooMuch = partProblems({ parts: [part(), REST], total: 1000 });
    expect(tooMuch[1]?.amount).toBe('The other parts leave nothing for this one');
    expect(areWithoutProblems(tooMuch)).toBe(false);
  });
});

type TargetFields = Parameters<typeof readTarget>[0];

const target = (fields: object) =>
  readTarget(
    {
      mode: 'add',
      text: '-46',
      day: 6,
      dayOfMonth: 5,
      date: null,
      repeat: false,
      every: 2,
      unit: 'week',
      ...fields,
    } as unknown as TargetFields,
    '2026-12',
  );

const labels = (...input: Parameters<typeof modeOptions>) =>
  modeOptions(...input).map(({ label }) => label);

describe('reading the target form', () => {
  it('needs an amount, and a date only where it has one', () => {
    const amount = 'Enter an amount, like 12.50';
    expect(target({ kind: 'monthly', text: '0' }).problems).toEqual({ amount, date: undefined });
    expect(target({ kind: 'monthly', text: '' }).problems).toHaveProperty('amount', amount);
    expect(target({ kind: 'yearly' }).problems).toEqual({
      amount: undefined,
      date: 'Choose a date',
    });
    expect(target({ kind: 'custom' }).problems).toHaveProperty('date', 'Choose a date');
    expect(target({ kind: 'monthly' })).toMatchObject({
      target: { amount: 4600, dueDate: '2000-01-05', unit: 'month', every: 1 },
    });
    expect(target({ kind: 'weekly' })).toMatchObject({
      target: { unit: 'week', every: 1, repeat: true },
    });
    expect(target({ kind: 'custom', date: '2027-01-01' })).toMatchObject({
      target: { unit: 'week', every: 2, repeat: false },
    });
  });

  it('says what each way of filling it does', () => {
    expect(labels('weekly', -500)).toEqual([
      'Set aside another £5.00/week',
      'Refill up to £5.00/week',
    ]);
    expect(labels('custom', 500)).toEqual(['Set aside £5.00', 'Refill up to £5.00']);
    expect(labels('monthly', null)).toEqual(['Set aside another ', 'Refill up to ']);
  });
});

describe('the rule form', () => {
  const food = { id: 'food', name: 'Food' } as Category;
  const read = (fields: Partial<Parameters<typeof readRule>[0]>) =>
    readRule({
      name: 'Shop',
      statement: 'set category = Food where payee = Shop',
      enabled: true,
      categories: [food],
      accounts: [] as Account[],
      was: undefined,
      ...fields,
    });

  it('starts from the rule, from what it’s made from, or empty', () => {
    const rule = { name: 'Old', enabled: false } as Rule;
    expect(startOf(rule, undefined)).toEqual({ name: 'Old', enabled: false, action: rule });
    expect(startOf(null, undefined)).toEqual({ name: '', enabled: true, action: undefined });
    expect(startOf(null, { name: 'New', query: 'payee = Shop', categoryId: 'food' })).toEqual({
      name: 'New',
      enabled: true,
      action: {
        query: 'payee = Shop',
        payee: null,
        memo: null,
        categoryId: 'food',
        transferAccountId: null,
      },
    });
  });

  it('says what’s wrong with the name and with the statement', () => {
    expect(read({})).toMatchObject({
      problems: { name: undefined, statement: undefined },
      fields: { categoryId: 'food' },
    });
    const statement = 'set category = Gone where payee = Shop';
    expect(read({ name: ' ', statement }).problems).toEqual({
      name: 'Give it a name',
      statement: 'There’s no category called Gone',
    });
  });
});

const problems = (fields: object = {}) =>
  findProblems({
    total: 1000,
    payee: 'Shop',
    choice: 'food',
    accountId: 'main',
    parts: [],
    ...fields,
  });

const FINE = { amount: undefined, payee: undefined, category: undefined, account: undefined };

describe('adding a transaction by hand', () => {
  it('names what’s missing', () => {
    expect(problems()).toEqual({ whole: FINE, parts: [] });
    expect(problems({ total: null }).whole.amount).toBe('Enter an amount, like 12.50');
    expect(problems({ payee: ' ' }).whole.payee).toBe('Who was it paid to?');
    expect(problems({ choice: null }).whole.category).toBe('Choose a category');
    expect(problems({ accountId: null }).whole.account).toBe('Choose an account');
  });

  it('needs no payee for a transfer, and no category once it’s split', () => {
    expect(problems({ payee: '', choice: 'transfer:savings' }).whole).toEqual(FINE);
    expect(
      problems({ payee: '', choice: 'transfer:savings', parts: [part(), REST] }).whole.payee,
    ).toBe('Who was it paid to?');
    expect(problems({ choice: null, parts: [part(), REST] }).whole).toEqual(FINE);
  });

  it('takes only amounts above nothing', () => {
    expect(['5', '0', '-5', ''].map((text) => positiveAmount(text))).toEqual([
      500,
      null,
      null,
      null,
    ]);
  });

  it('says what happens next once it’s saved', () => {
    expect(savedText({ source: 'manual' })).toBe('Added');
    expect(savedText({ source: 'bank' })).toContain('paired with the bank’s transaction');
    expect(savedText({ source: 'manual', awaitingBank: true })).toContain('waits on the home page');
    expect(savedText({ source: 'manual', awaitingBank: true, pendingImportId: 'p' })).toContain(
      'hasn’t settled yet',
    );
  });
});

const paymentProblems = (fields: object = {}) =>
  findPaymentProblems({
    name: 'Car',
    date: '2026-12-14',
    until: '',
    isOnce: false,
    amount: 100,
    today: '2026-12-14',
    ...fields,
  });

describe('a payment in a scenario', () => {
  it('names each thing that’s wrong', () => {
    const none = { name: undefined, amount: undefined, date: undefined, until: undefined };
    expect(paymentProblems()).toEqual(none);
    expect(paymentProblems({ name: ' ', amount: 0, date: '' })).toEqual({
      name: 'Give it a name',
      amount: 'Enter an amount, like 12.50',
      date: 'Choose a date',
      until: undefined,
    });
    expect(paymentProblems({ until: '2026-12-13' })).toHaveProperty(
      'until',
      'It must end after the first payment',
    );
    expect(paymentProblems({ until: '2026-12-14' })).toEqual(none);
  });

  it('starts from today when it’s a one-off', () => {
    expect(paymentProblems({ isOnce: true })).toHaveProperty('date', undefined);
    expect(paymentProblems({ isOnce: true, date: '2026-12-13' })).toHaveProperty(
      'date',
      'Scenarios start from today, so choose a later date',
    );
    expect(paymentProblems({ date: '2026-12-13' })).toHaveProperty('date', undefined);
  });
});
