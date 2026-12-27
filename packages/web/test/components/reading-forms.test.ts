import {
  type Account,
  type Category,
  INCOME_CATEGORY_ID,
  type Rule,
  SPLIT_CATEGORY_ID,
  type Transaction,
  TRANSFER_CATEGORY_ID,
} from '@budget/core';
import { describe, expect, it } from 'vitest';
import { changeOf, changeSums, isChangeValid } from '#src/components/ChangePayment/ChangeForm/change-sums.ts';
import { isChanged } from '#src/components/ChangePayment/ChangeForm/is-changed.ts';
import { tidyTags } from '#src/components/EditTransactionForm/tidy-tags.ts';
import { transactionChanges } from '#src/components/EditTransactionForm/transaction-changes.ts';
import { readSchedule } from '#src/components/RecurringForm/read-schedule.ts';
import { blankSchedule } from '#src/components/RecurringForm/recurring-input.ts';
import { readRule } from '#src/components/RuleForm/read-rule.ts';
import { startOf } from '#src/components/RuleForm/start-of.ts';
import { scheduleFromSuggestion } from '#src/components/ScheduleSuggestions/schedule-from-suggestion.ts';
import { splitOf, startingLines } from '#src/components/SplitEditor/split-lines.ts';
import { modeOptions } from '#src/components/TargetEditor/TargetForm/mode-options.ts';
import { readTarget } from '#src/components/TargetEditor/TargetForm/read-target.ts';
import { findProblems, isWithoutProblems, leftToSplit } from '#src/pages/AddTransactionPage/HandEntryForm/find-problems.ts';
import { positiveAmount } from '#src/pages/AddTransactionPage/HandEntryForm/positive-amount.ts';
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
  scheduleFromSuggestion({ amount, categoryId } as Parameters<typeof scheduleFromSuggestion>[0]).isSalary;

describe('reading the scheduled payment form', () => {
  it('takes the amount as money out or in, whatever sign it’s typed with', () => {
    expect(schedule({})).toMatchObject({ schedule: { amount: -50_000, query: 'payee = Landlord', nextDate: null } });
    expect(schedule({ amountText: '-500' })).toMatchObject({ schedule: { amount: -50_000 } });
    expect(schedule({ amountText: '-500', direction: 'inflow' })).toMatchObject({ schedule: { amount: 50_000 } });
    expect(schedule({ amountText: '  ' })).toMatchObject({ schedule: { amount: null } });
    expect(schedule({ amountText: 'lots' })).toHaveProperty('problems.amount', 'Enter an amount, like 12.50');
  });

  it('keeps the next date only when it’s been changed', () => {
    expect(schedule({ nextShown: '2027-01-05' })).toMatchObject({ schedule: { nextDate: '2027-01-05' } });
  });

  it('is a salary only for money in', () => {
    expect(schedule({ isSalary: true })).toMatchObject({ schedule: { isSalary: false } });
    expect(schedule({ isSalary: true, direction: 'inflow' })).toMatchObject({ schedule: { isSalary: true } });
    expect(schedule({ direction: 'inflow' })).toMatchObject({ schedule: { isSalary: false } });
    expect(blankSchedule()).toHaveProperty('isSalary', false);
    expect(isSuggestedSalary(100, INCOME_CATEGORY_ID)).toBe(true);
    expect(isSuggestedSalary(-100, INCOME_CATEGORY_ID)).toBe(false);
    expect(isSuggestedSalary(100, 'food')).toBe(false);
  });
});

const LINE = { categoryId: 'food', amount: '10' };

const payment = (fields: object = {}) => {
  const all = {
    date: '2026-12-10',
    due: '2026-12-10',
    amountText: '50',
    restTo: 'rent',
    sign: -1,
    usual: { amount: -5000 },
    lines: [],
    ...fields,
  } as unknown as Parameters<typeof isChangeValid>[0];
  const sums = changeSums(all);
  return { sums, isValid: isChangeValid(all, sums), change: () => changeOf(all, sums) };
};

describe('changing one payment', () => {
  it('changes nothing when it’s as usual', () => {
    expect(payment()).toMatchObject({ isValid: true, sums: { size: 5000, rest: 5000, isSplit: false, onTop: null } });
    expect(payment().change()).toBeNull();
    expect(payment({ date: '2026-12-11' }).change()).toEqual({ date: '2026-12-11', amount: -5000, splits: [] });
    expect(payment({ amountText: '60' }).change()).toEqual({ date: '2026-12-10', amount: -6000, splits: [] });
    expect(payment({ amountText: ' ' })).toMatchObject({ isValid: true, sums: { isBlank: true, size: null } });
  });

  it('shares it out when the parts fit', () => {
    const split = payment({ lines: [LINE] });
    expect(split).toMatchObject({ isValid: true, sums: { sizes: [1000], rest: 4000, onTop: 6000 } });
    expect(split.change()).toEqual({
      date: '2026-12-10',
      amount: -5000,
      splits: [
        { categoryId: 'rent', amount: -4000 },
        { categoryId: 'food', amount: -1000 },
      ],
    });
    expect(payment({ lines: [LINE], amountText: '60' }).sums.onTop).toBeNull();
    expect(payment({ lines: [LINE], usual: { amount: null } }).sums.onTop).toBeNull();
    expect(payment({ lines: [{ ...LINE, amount: '' }] }).sums.onTop).toBeNull();
  });

  it('can’t be saved with something missing', () => {
    for (const fields of [
      { date: '' },
      { amountText: 'lots' },
      { lines: [LINE], restTo: null },
      { lines: [{ ...LINE, amount: '50' }] },
      { lines: [LINE, { ...LINE, categoryId: null }] },
      { lines: [LINE, { ...LINE, amount: '' }] },
    ]) {
      expect(payment(fields)).toHaveProperty('isValid', false);
    }
  });

  it('counts as changed by its date, amount or parts', () => {
    const usual = { date: '2026-12-10', due: '2026-12-10', amount: -100, usual: { amount: -100 }, splits: [] };
    const hasChanged = (fields: object) => isChanged({ ...usual, ...fields } as unknown as Parameters<typeof isChanged>[0]);
    expect(hasChanged({})).toBe(false);
    expect(hasChanged({ date: '2026-12-11' })).toBe(true);
    expect(hasChanged({ amount: -200 })).toBe(true);
    expect(hasChanged({ splits: [{}] })).toBe(true);
  });
});

const transaction = (fields: Partial<Transaction> = {}) =>
  ({ categoryId: 'food', transferAccountId: null, amount: -1000, splits: [], ...fields }) as Transaction;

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
    expect(edited({})).toEqual({ date: '2026-12-10', payee: 'Shop', memo: 'Memo', note: 'Note', tags: [], amount: -1000 });
    expect(edited({ direction: 'inflow', choice: 'fun' })).toMatchObject({ amount: 1000, categoryId: 'fun', transferAccountId: null });
  });

  it('leaves out the payee of a transfer', () => {
    const transfer = transaction({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'cash' });
    expect(edited({ choice: `${TRANSFER_CATEGORY_ID}:cash` }, transfer)).not.toHaveProperty('payee');
    expect(edited({ choice: `${TRANSFER_CATEGORY_ID}:cash` })).not.toHaveProperty('payee');
  });

  it('keeps each tag once', () => {
    expect(tidyTags(['Treats', ' treats ', '', 'food'])).toHaveLength(2);
  });
});

const readPart = (choice: string) => splitOf({ line: { choice, amount: '4', payee: ' A ' }, amount: -400 });

describe('splitting a transaction', () => {
  it('starts from its parts, or from the whole and an empty one', () => {
    const splits = [
      { categoryId: 'food', transferAccountId: null, amount: -600, payee: 'A' },
      { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'cash', amount: -400, payee: '' },
    ];
    expect(startingLines(transaction({ categoryId: SPLIT_CATEGORY_ID, splits }))).toEqual([
      { choice: 'food', amount: '6.00', payee: 'A' },
      { choice: `${TRANSFER_CATEGORY_ID}:cash`, amount: '4.00', payee: '' },
    ]);
    expect(startingLines(transaction())).toEqual([
      { choice: 'food', amount: '10.00', payee: '' },
      { choice: null, amount: '', payee: '' },
    ]);
  });

  it('names who a part was paid to, unless it’s a transfer', () => {
    expect(readPart('food')).toEqual({ categoryId: 'food', transferAccountId: null, amount: -400, payee: 'A' });
    expect(readPart(`${TRANSFER_CATEGORY_ID}:cash`)).toMatchObject({ transferAccountId: 'cash', payee: '' });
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

const labels = (...input: Parameters<typeof modeOptions>) => modeOptions(...input).map(({ label }) => label);

describe('reading the target form', () => {
  it('needs an amount, and a date only where it has one', () => {
    const amount = 'Enter an amount, like 12.50';
    expect(target({ kind: 'monthly', text: '0' }).problems).toEqual({ amount, date: undefined });
    expect(target({ kind: 'monthly', text: '' }).problems).toHaveProperty('amount', amount);
    expect(target({ kind: 'yearly' }).problems).toEqual({ amount: undefined, date: 'Choose a date' });
    expect(target({ kind: 'custom' }).problems).toHaveProperty('date', 'Choose a date');
    expect(target({ kind: 'monthly' })).toMatchObject({ target: { amount: 4600, dueDate: '2000-01-05', unit: 'month', every: 1 } });
    expect(target({ kind: 'weekly' })).toMatchObject({ target: { unit: 'week', every: 1, repeat: true } });
    expect(target({ kind: 'custom', date: '2027-01-01' })).toMatchObject({ target: { unit: 'week', every: 2, repeat: false } });
  });

  it('says what each way of filling it does', () => {
    expect(labels('weekly', -500)).toEqual(['Set aside another £5.00/week', 'Refill up to £5.00/week']);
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
      action: { query: 'payee = Shop', payee: null, memo: null, categoryId: 'food', transferAccountId: null },
    });
  });

  it('says what’s wrong with the name and with the statement', () => {
    expect(read({})).toMatchObject({ problems: { name: undefined, statement: undefined }, fields: { categoryId: 'food' } });
    const statement = 'set category = Gone where payee = Shop';
    expect(read({ name: ' ', statement }).problems).toEqual({ name: 'Give it a name', statement: 'There’s no category called Gone' });
  });
});

const problems = (fields: object = {}) =>
  findProblems({ total: 1000, payee: 'Shop', categoryId: 'food', accountId: 'main', parts: [], ...fields });

const part = (fields: object = {}) => ({ categoryId: 'food', amount: '6', ...fields }) as never;

describe('adding a transaction by hand', () => {
  it('names what’s missing', () => {
    expect(isWithoutProblems(problems())).toBe(true);
    expect(problems({ total: null })).toHaveProperty('amount', 'Enter an amount, like 12.50');
    expect(problems({ payee: ' ' })).toHaveProperty('payee', 'Who was it paid to?');
    expect(problems({ categoryId: null })).toHaveProperty('category', 'Choose a category');
    expect(problems({ accountId: null })).toHaveProperty('account', 'Choose an account');
    expect(isWithoutProblems(problems({ accountId: null }))).toBe(false);
  });

  it('wants parts that add up, each with a category and an amount', () => {
    const splitProblems = (...parts: never[]) => problems({ categoryId: null, parts });
    const whole = splitProblems(part(), part({ amount: '4' }));
    expect(isWithoutProblems(whole)).toBe(true);
    expect(splitProblems(part(), part({ amount: '3' }))).toMatchObject({ category: undefined, left: '£1.00 still to split' });
    expect(splitProblems(part(), part({ amount: '5' }))).toHaveProperty('left', '£1.00 too much');
    const unfinished = splitProblems(part({ amount: '10' }), part({ categoryId: null, amount: '' }));
    expect(unfinished).toMatchObject({
      left: undefined,
      parts: [{}, { category: 'Choose a category', amount: 'Enter an amount, like 12.50' }],
    });
    expect(isWithoutProblems(unfinished)).toBe(false);
    expect(problems({ total: null, parts: [part()] })).toHaveProperty('left', undefined);
    expect(leftToSplit({ total: null, parts: [part()] })).toBe(-600);
  });

  it('takes only amounts above nothing', () => {
    expect(['5', '0', '-5', ''].map((text) => positiveAmount(text))).toEqual([500, null, null, null]);
  });

  it('says what happens next once it’s saved', () => {
    expect(savedText({ source: 'manual' })).toBe('Added');
    expect(savedText({ source: 'bank' })).toContain('paired with the bank’s transaction');
    expect(savedText({ source: 'manual', awaitingBank: true })).toContain('waits on the home page');
    expect(savedText({ source: 'manual', awaitingBank: true, pendingImportId: 'p' })).toContain('hasn’t settled yet');
  });
});

const paymentProblems = (fields: object = {}) =>
  findPaymentProblems({ name: 'Car', date: '2026-12-14', until: '', isOnce: false, amount: 100, today: '2026-12-14', ...fields });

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
    expect(paymentProblems({ until: '2026-12-13' })).toHaveProperty('until', 'It must end after the first payment');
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
