import { describe, expect, it } from 'vitest';
import {
  boundedQuery,
  dateBounds,
  TRANSFER_CATEGORY_ID,
  addDays,
  addPeriod,
  isPaid,
  nextDue,
  occurrences,
  stepDate,
  toleranceDays,
  updateRecurringSchema,
  automate,
  fuzzyIncludes,
  conditionsToQuery,
  matchesQueryText,
  recurringSchema,
  RULE_DOES_NOTHING,
  ruleSchema,
  substringDistance,
  type Condition,
  type Matchable,
  type RecurringTransaction,
  type Rule,
} from '../src/index.ts';

const tx = (overrides: Partial<Matchable> = {}): Matchable => ({
  accountId: 'acc-1',
  date: '2026-12-14',
  amount: -2599,
  payee: 'LONDIS 1234 LONDON',
  memo: 'Card payment',
  ...overrides,
});

describe('fuzzy matching', () => {
  it('measures the edits to the closest run of characters', () => {
    expect(substringDistance('londis1234', 'londis')).toBe(0);
    expect(substringDistance('londs1234', 'londis')).toBe(1);
    expect(substringDistance('abc', 'xyz')).toBe(3);
  });

  it('ignores case, spacing and punctuation, and allows typos in longer words', () => {
    expect(fuzzyIncludes('LONDIS-1234 LDN', 'londis')).toBe(true);
    expect(fuzzyIncludes('Tesco Express', 'tescoexpress')).toBe(true);
    expect(fuzzyIncludes('NETFLX.COM', 'netflix')).toBe(true);
    expect(fuzzyIncludes('SAINSBURYS', 'sainsbury’s')).toBe(true);
    expect(fuzzyIncludes('foo bar', 'fob')).toBe(false);
    expect(fuzzyIncludes('Archies - Piccadilly', 'Dilf')).toBe(false);
    expect(fuzzyIncludes('Archies - Piccadilly', 'Picadilly')).toBe(true);
    // Only punctuation or emoji to go on: it has to be there.
    expect(fuzzyIncludes('Sam 🍕', '🍕')).toBe(true);
    expect(fuzzyIncludes('Tesco', '🍕')).toBe(false);
    expect(fuzzyIncludes('Marks & Spencer', '&')).toBe(true);
    expect(fuzzyIncludes('Tesco', '&')).toBe(false);
    expect(fuzzyIncludes('NOW TV', 'nowtw')).toBe(true);
    expect(fuzzyIncludes('Amazon', 'netflix')).toBe(false);
  });
});

// Conditions are converted to queries, which must match just what they did.
const matchesAll = (conditions: Condition[], transaction: Matchable) => matchesQueryText(conditionsToQuery(conditions), transaction);
const matchesCondition = (condition: Condition, transaction: Matchable) => matchesAll([condition], transaction);

describe('conditions as queries', () => {
  const text = (
    operator: 'contains' | 'is' | 'starts_with' | 'fuzzy',
    value: string,
    field: 'payee' | 'memo' | 'either' = 'payee',
  ): Condition => ({
    type: 'text',
    field,
    operator,
    value,
  });

  it('matches text in the payee, memo or either', () => {
    expect(matchesCondition(text('contains', 'londis'), tx())).toBe(true);
    expect(matchesCondition(text('contains', 'card'), tx())).toBe(false);
    expect(matchesCondition(text('contains', 'card', 'memo'), tx())).toBe(true);
    expect(matchesCondition(text('contains', 'card', 'either'), tx())).toBe(true);
    expect(matchesCondition(text('is', ' card  PAYMENT ', 'memo'), tx())).toBe(true);
    expect(matchesCondition(text('is', 'londis'), tx())).toBe(false);
    expect(matchesCondition(text('starts_with', 'londis 12'), tx())).toBe(true);
    expect(matchesCondition(text('starts_with', 'london'), tx())).toBe(false);
    expect(matchesCondition(text('fuzzy', 'lnodis'), tx())).toBe(true);
  });

  it('matches the size and direction of the amount', () => {
    const amount = (direction: 'outflow' | 'inflow' | 'either', min: number | null, max: number | null): Condition => ({
      type: 'amount',
      direction,
      min,
      max,
    });
    expect(matchesCondition(amount('outflow', 2000, 3000), tx())).toBe(true);
    expect(matchesCondition(amount('outflow', 2000, 2500), tx())).toBe(false);
    expect(matchesCondition(amount('outflow', 3000, null), tx())).toBe(false);
    expect(matchesCondition(amount('outflow', null, null), tx({ amount: 100 }))).toBe(false);
    expect(matchesCondition(amount('inflow', null, null), tx())).toBe(false);
    expect(matchesCondition(amount('inflow', 50, null), tx({ amount: 100 }))).toBe(true);
    expect(matchesCondition(amount('either', null, 2599), tx())).toBe(true);
  });

  it('matches dates, days of the month and accounts', () => {
    expect(matchesCondition({ type: 'date', from: '2026-12-01', to: '2026-12-31' }, tx())).toBe(true);
    expect(matchesCondition({ type: 'date', from: '2026-12-15', to: null }, tx())).toBe(false);
    expect(matchesCondition({ type: 'date', from: null, to: '2026-12-13' }, tx())).toBe(false);
    expect(matchesCondition({ type: 'date', from: null, to: null }, tx())).toBe(true);
    expect(matchesCondition({ type: 'day_of_month', from: 10, to: 20 }, tx())).toBe(true);
    expect(matchesCondition({ type: 'day_of_month', from: 15, to: 20 }, tx())).toBe(false);
    // 28th to the 3rd wraps over the end of the month.
    expect(matchesCondition({ type: 'day_of_month', from: 28, to: 3 }, tx({ date: '2026-12-30' }))).toBe(true);
    expect(matchesCondition({ type: 'day_of_month', from: 28, to: 3 }, tx({ date: '2026-12-02' }))).toBe(true);
    expect(matchesCondition({ type: 'day_of_month', from: 28, to: 3 }, tx())).toBe(false);
    expect(matchesCondition({ type: 'account', accountId: 'acc-1' }, tx())).toBe(true);
    expect(matchesCondition({ type: 'account', accountId: 'acc-2' }, tx())).toBe(false);
  });

  it('needs every condition, and an empty list matches nothing', () => {
    const conditions: Condition[] = [
      { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' },
      { type: 'amount', direction: 'outflow', min: 2000, max: 3000 },
    ];
    expect(matchesAll(conditions, tx())).toBe(true);
    expect(matchesAll(conditions, tx({ amount: -5000 }))).toBe(false);
    expect(matchesAll([], tx())).toBe(false);
  });

  it('turns a condition around with NOT, and joins them with AND before OR', () => {
    const londis: Condition = { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' };
    const tesco: Condition = { type: 'text', field: 'payee', operator: 'contains', value: 'tesco', join: 'or' };
    const small: Condition = { type: 'amount', direction: 'outflow', min: null, max: 1000 };
    expect(matchesAll([{ ...londis, not: true }], tx())).toBe(false);
    expect(matchesAll([{ ...londis, not: true }], tx({ payee: 'Tesco' }))).toBe(true);
    // Londis, or a small Tesco shop: AND binds tighter.
    const conditions = [londis, tesco, small];
    expect(matchesAll(conditions, tx())).toBe(true);
    expect(matchesAll(conditions, tx({ payee: 'Tesco', amount: -500 }))).toBe(true);
    expect(matchesAll(conditions, tx({ payee: 'Tesco' }))).toBe(false);
    // A join on the first condition means nothing.
    expect(matchesAll([{ ...tesco, not: true }], tx())).toBe(true);
  });

  it('writes each kind of condition as the query that does the same', () => {
    const name = (id: string) => (id === 'acc-1' ? 'Current account' : id);
    const query = (conditions: Condition[]) => conditionsToQuery(conditions, name);
    expect(query([{ type: 'text', field: 'either', operator: 'starts_with', value: 'Bee Barbers' }])).toBe('text ^ "Bee Barbers"');
    expect(query([{ type: 'amount', direction: 'outflow', min: 1500, max: 3000 }])).toBe(
      'direction = out and amount >= 15.00 and amount <= 30.00',
    );
    expect(query([{ type: 'amount', direction: 'inflow', min: 1199, max: 1199 }])).toBe('direction = in and amount = 11.99');
    expect(query([{ type: 'amount', direction: 'either', min: null, max: null }])).toBe('amount >= 0');
    expect(query([{ type: 'date', from: null, to: null }])).toBe('date >= 0001-01-01');
    expect(query([{ type: 'day_of_month', from: 5, to: 5 }])).toBe('day = 5');
    expect(query([{ type: 'day_of_month', from: 28, to: 3, not: true }])).toBe('not (day >= 28 or day <= 3)');
    expect(query([{ type: 'day_of_month', from: 1, to: 3, not: true }])).toBe('not (day >= 1 and day <= 3)');
    expect(query([{ type: 'account', accountId: 'acc-1', not: true }])).toBe('not account = "Current account"');
    expect(
      query([
        { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' },
        { type: 'text', field: 'memo', operator: 'is', value: 'x', join: 'or' },
        { type: 'amount', direction: 'either', min: 100, max: null },
      ]),
    ).toBe('payee ~~ londis or (memo = x and amount >= 1.00)');
    expect(conditionsToQuery([])).toBe('');
    // A query that's empty or doesn't read matches nothing.
    expect(matchesQueryText('', tx())).toBe(false);
    expect(matchesQueryText('payee = (', tx())).toBe(false);
    // Accounts are known by id when there's no name for them.
    expect(conditionsToQuery([{ type: 'account', accountId: 'acc-1' }])).toBe('account = acc-1');
  });
});

describe('schedules', () => {
  it('lists the dates a schedule falls on, keeping month ends steady', () => {
    const monthly = { frequency: 'monthly' as const, anchorDate: '2026-01-31' };
    expect(occurrences(monthly, '2026-02-01', '2026-05-31')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
    // Long after the anchor, and before it.
    expect(occurrences(monthly, '2033-06-01', '2033-07-31')).toEqual(['2033-06-30', '2033-07-31']);
    expect(occurrences(monthly, '2025-11-01', '2025-11-30')).toEqual(['2025-11-30']);
    expect(occurrences({ frequency: 'weekly', anchorDate: '2026-12-01' }, '2026-12-01', '2026-12-20')).toEqual([
      '2026-12-01',
      '2026-12-08',
      '2026-12-15',
    ]);
    expect(occurrences({ frequency: 'yearly', anchorDate: '2024-02-29' }, '2027-01-01', '2028-12-31')).toEqual([
      '2027-02-28',
      '2028-02-29',
    ]);
    expect(occurrences({ frequency: 'once', anchorDate: '2026-12-10' }, '2026-12-01', '2026-12-31')).toEqual(['2026-12-10']);
    expect(occurrences({ frequency: 'once', anchorDate: '2027-01-10' }, '2026-12-01', '2026-12-31')).toEqual([]);
    expect(occurrences({ frequency: 'monthly', anchorDate: null }, '2026-12-01', '2026-12-31')).toEqual([]);
    expect(stepDate('2026-12-31', 'quarterly', -1)).toBe('2026-09-30');
  });

  it('counts a payment as paid when one lands near its due date', () => {
    expect(isPaid({ frequency: 'monthly' }, '2026-12-01', ['2026-12-05'])).toBe(true);
    expect(isPaid({ frequency: 'monthly' }, '2026-12-01', ['2026-11-24'])).toBe(true);
    expect(isPaid({ frequency: 'monthly' }, '2026-12-01', ['2026-11-01', '2026-12-09'])).toBe(false);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('works out when the next payment is due', () => {
    expect(nextDue({ frequency: 'once', anchorDate: '2026-12-10' }, null)).toBe('2026-12-10');
    expect(nextDue({ frequency: 'once', anchorDate: '2026-12-10' }, '2026-12-11')).toBeNull();
    expect(nextDue({ frequency: 'monthly', anchorDate: null }, null)).toBeNull();
    expect(nextDue({ frequency: 'monthly', anchorDate: null }, '2026-12-03')).toBe('2027-01-03');
    expect(nextDue({ frequency: 'monthly', anchorDate: '2026-10-01' }, null)).toBe('2026-10-01');
    // Paid a few days late, the series still follows its calendar.
    expect(nextDue({ frequency: 'monthly', anchorDate: '2026-10-01' }, '2026-12-03')).toBe('2027-01-01');
  });

  it('follows on from a next payment that isn’t one period after the first', () => {
    // Paid late on 20 Nov after bouncing; back on the 15th from December.
    const late = { frequency: 'monthly' as const, anchorDate: '2026-11-20', nextDate: '2026-12-15' };
    expect(occurrences(late, '2026-11-01', '2027-02-28')).toEqual(['2026-11-20', '2026-12-15', '2027-01-15', '2027-02-15']);
    expect(occurrences(late, '2027-01-01', '2027-01-31')).toEqual(['2027-01-15']);
    expect(nextDue(late, '2026-11-20')).toBe('2026-12-15');
    expect(nextDue(late, null)).toBe('2026-11-20');
    // A next date that isn't after the first is ignored.
    expect(occurrences({ ...late, nextDate: '2026-11-01' }, '2026-11-01', '2026-12-31')).toEqual(['2026-11-20', '2026-12-20']);
    const base = { name: 'Rent', frequency: 'monthly', query: 'account = a' };
    expect(recurringSchema.safeParse({ ...base, anchorDate: '2026-11-20', nextDate: '2026-12-15' }).success).toBe(true);
    expect(recurringSchema.safeParse({ ...base, anchorDate: '2026-11-20', nextDate: '2026-11-10' }).success).toBe(false);
    expect(recurringSchema.safeParse({ ...base, nextDate: '2026-12-15' }).success).toBe(false);
  });

  it('needs a date', () => {
    const base = { name: 'Car tax', query: 'account = a' };
    expect(recurringSchema.safeParse({ ...base, frequency: 'once' }).success).toBe(false);
    expect(recurringSchema.parse({ ...base, frequency: 'once', anchorDate: '2027-03-01', amount: -19000, isSalary: false })).toMatchObject({
      anchorDate: '2027-03-01',
      amount: -19000,
    });
    for (const anchorDate of [undefined, null]) {
      const { error } = recurringSchema.safeParse({ ...base, frequency: 'monthly', anchorDate });
      expect(error?.issues.map((issue) => issue.message)).toEqual(['Choose a date, or the budget and forecast will leave it out']);
    }
    expect(recurringSchema.safeParse({ ...base, frequency: 'monthly', anchorDate: 'soon' }).success).toBe(false);
    expect(updateRecurringSchema.safeParse({ anchorDate: null }).success).toBe(false);
    expect(updateRecurringSchema.safeParse({ frequency: 'once' }).success).toBe(false);
    expect(updateRecurringSchema.safeParse({ name: 'x' }).success).toBe(true);
  });
});

describe('addPeriod', () => {
  it('steps by weeks, months, quarters and years, clamping month ends', () => {
    // (One-offs have no next period; see nextDue.)
    expect(addPeriod('2026-12-28', 'weekly')).toBe('2027-01-04');
    expect(addPeriod('2026-12-28', 'fortnightly')).toBe('2027-01-11');
    expect(addPeriod('2027-01-31', 'monthly')).toBe('2027-02-28');
    expect(addPeriod('2026-12-15', 'monthly')).toBe('2027-01-15');
    expect(addPeriod('2026-11-30', 'quarterly')).toBe('2027-02-28');
    expect(addPeriod('2028-02-29', 'yearly')).toBe('2029-02-28');
  });
});

describe('custom repeats', () => {
  it('repeats every so many days, weeks, months or years', () => {
    expect(addPeriod('2026-12-11', 'every 4 weeks')).toBe('2027-01-08');
    expect(addPeriod('2026-12-11', 'every 10 days')).toBe('2026-12-21');
    expect(addPeriod('2026-12-31', 'every 2 months')).toBe('2027-02-28');
    expect(addPeriod('2026-12-11', 'every 2 years')).toBe('2028-12-11');
    // Twice in a month when it fits.
    expect(occurrences({ frequency: 'every 4 weeks', anchorDate: '2026-12-11' }, '2027-04-01', '2027-04-30')).toEqual([
      '2027-04-02',
      '2027-04-30',
    ]);
  });

  it('finds the next payment however far off it is', () => {
    expect(nextDue({ frequency: 'every 4 weeks', anchorDate: '2026-12-11' }, '2026-12-11')).toBe('2027-01-08');
    expect(nextDue({ frequency: 'every 3 years', anchorDate: '2026-12-11' }, '2026-12-11')).toBe('2029-12-11');
  });

  it('never lets one payment count as two', () => {
    const named = ['once', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'] as const;
    expect(named.map(toleranceDays)).toEqual([7, 3, 5, 7, 14, 14]);
    const days = [1, 2, 3, 6, 13, 27, 28, 83, 84];
    expect(days.map((count) => toleranceDays(`every ${count} days`))).toEqual([0, 0, 1, 2, 5, 5, 7, 7, 14]);
  });

  it('takes only whole repeats up to the most allowed', () => {
    const valid = (frequency: string) =>
      recurringSchema.safeParse({ name: 'Gym', query: 'payee = a', anchorDate: '2026-12-11', frequency }).success;
    expect(['every 1 days', 'every 4 weeks', 'every 365 days', 'monthly'].map(valid)).toEqual([true, true, true, true]);
    const wrong = ['every 0 weeks', 'every 366 days', 'every 1.5 months', 'every 4 hours', 'every -1 days', 'often'];
    expect(wrong.map(valid)).toEqual(wrong.map(() => false));
  });
});

describe('automate', () => {
  const londis: Condition = { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' };
  const small: Condition = { type: 'amount', direction: 'outflow', min: null, max: 1000 };
  const rule = (id: string, categoryId: string, conditions: Condition[], enabled = true): Rule => ({
    id,
    name: id,
    sortOrder: 0,
    enabled,
    query: conditionsToQuery(conditions),
    categoryId,
    transferAccountId: null,
    payee: null,
    memo: null,
  });
  const series = (id: string, categoryId: string | null, conditions: Condition[]): RecurringTransaction => ({
    id,
    name: id,
    nextDate: null,
    frequency: 'monthly',
    categoryId,
    query: conditionsToQuery(conditions),
    sortOrder: 0,
    amount: null,
    anchorDate: null,
    isSalary: false,
  });

  it('uses the first enabled rule that matches', () => {
    const rules = [rule('off', 'x', [londis], false), rule('small', 'snacks', [londis, small]), rule('shop', 'groceries', [londis])];
    expect(automate(tx(), rules, [])).toEqual({
      payee: null,
      memo: null,
      categoryId: 'groceries',
      recurringId: null,
      transferAccountId: null,
    });
    expect(automate(tx({ amount: -500 }), rules, [])).toEqual({
      payee: null,
      memo: null,
      categoryId: 'snacks',
      recurringId: null,
      transferAccountId: null,
    });
    expect(automate(tx({ payee: 'Tesco' }), rules, [])).toEqual({
      payee: null,
      memo: null,
      categoryId: null,
      recurringId: null,
      transferAccountId: null,
    });
  });

  it('renames the payee first, then categorises by the new name', () => {
    const tesco: Condition = { type: 'text', field: 'payee', operator: 'is', value: 'Tesco' };
    const rename = {
      ...rule('rename', 'x', [{ type: 'text', field: 'payee', operator: 'is', value: 'TESCO STORES 123' }]),
      categoryId: null,
      payee: 'Tesco',
    };
    const off = { ...rename, id: 'off', enabled: false, payee: 'Nope' };
    const rules = [off, rename, rule('food', 'groceries', [tesco])];
    expect(automate(tx({ payee: 'TESCO STORES 123' }), rules, [])).toEqual({
      payee: 'Tesco',
      memo: null,
      categoryId: 'groceries',
      recurringId: null,
      transferAccountId: null,
    });
    expect(automate(tx({ payee: 'TESCO STORES 123' }), rules, [series('shop', 'bills', [tesco])])).toEqual({
      payee: 'Tesco',
      memo: null,
      categoryId: 'bills',
      recurringId: 'shop',
      transferAccountId: null,
    });
    // A rule that only renames never sets a category.
    expect(automate(tx({ payee: 'TESCO STORES 123' }), [rename], [])).toEqual({
      payee: 'Tesco',
      memo: null,
      categoryId: null,
      recurringId: null,
      transferAccountId: null,
    });
  });

  it('sets the category of a rule that also renames, by the bank’s name', () => {
    const both = {
      ...rule('eats', 'junk', [{ type: 'text', field: 'payee', operator: 'fuzzy', value: 'Abm Catering LTD - Zen' }]),
      payee: 'Eats (Bet365)',
    };
    expect(automate(tx({ payee: 'Abm Catering LTD - Zen' }), [both], [])).toMatchObject({ payee: 'Eats (Bet365)', categoryId: 'junk' });
  });

  it('sets the memo from the first rule that matches and sets one, whatever sets the category', () => {
    const memo = (id: string, query: string, text: string | null, extra: Partial<Rule> = {}): Rule => ({
      ...rule(id, '', []),
      categoryId: null,
      query,
      memo: text,
      ...extra,
    });
    const londis1 = tx({ memo: 'REF 123' });
    const rules = [
      memo('off', 'memo ~ ref', 'Off', { enabled: false }),
      memo('rename', 'payee ~ londis', null, { payee: 'Corner shop' }),
      memo('first', 'payee = "Corner shop" and memo ~ ref', 'Milk run'),
      memo('second', 'memo ~ ref', 'Too late'),
    ];
    expect(automate(londis1, rules, [series('weekly', 'bills', [londis])])).toEqual({
      payee: 'Corner shop',
      memo: 'Milk run',
      categoryId: 'bills',
      recurringId: 'weekly',
      transferAccountId: null,
    });
    // A category goes by the new memo, or the bank's with either name.
    for (const query of ['memo = "Milk run"', 'memo ~ ref', 'payee = "Corner shop" and memo ~ ref', 'payee ~ londis and memo ~ ref']) {
      expect(automate(londis1, [...rules, memo('c', query, null, { categoryId: 'food' })], []).categoryId).toBe('food');
    }
    // Blank clears it.
    expect(automate(londis1, [memo('clear', 'memo ~ ref', '')], [])).toMatchObject({ payee: null, memo: '' });
  });

  it('lets a recurring transaction claim a match, and its category beats the rules', () => {
    const rules = [rule('shop', 'groceries', [londis])];
    expect(automate(tx(), rules, [series('weekly-shop', 'bills', [londis])])).toEqual({
      payee: null,
      memo: null,
      categoryId: 'bills',
      recurringId: 'weekly-shop',
      transferAccountId: null,
    });
    expect(automate(tx(), rules, [series('weekly-shop', null, [londis])])).toEqual({
      payee: null,
      memo: null,
      categoryId: 'groceries',
      recurringId: 'weekly-shop',
      transferAccountId: null,
    });
  });

  it('only matches a recurring transaction from the first date in its query', () => {
    const fromJan = { ...series('rent', 'bills', [londis]) };
    fromJan.query = boundedQuery(fromJan.query, '2027-01-01', null);
    expect(automate(tx(), [], [fromJan]).recurringId).toBeNull();
    expect(automate(tx({ date: '2027-01-02' }), [], [fromJan]).recurringId).toBe('rent');
  });

  it('stops at the last date in a schedule’s query', () => {
    const ends = { ...series('loan', 'bills', [londis]) };
    ends.query = boundedQuery(ends.query, null, '2026-12-10');
    expect(automate(tx({ date: '2026-12-10' }), [], [ends]).recurringId).toBe('loan');
    expect(automate(tx({ date: '2026-12-11' }), [], [ends]).recurringId).toBeNull();
    const monthly = { frequency: 'monthly' as const, anchorDate: '2026-10-10', query: 'date <= 2026-12-10' };
    expect(occurrences(monthly, '2026-10-01', '2027-03-01')).toEqual(['2026-10-10', '2026-11-10', '2026-12-10']);
    expect(nextDue(monthly, '2026-11-10')).toBe('2026-12-10');
    expect(nextDue(monthly, '2026-12-10')).toBeNull();
    expect(nextDue({ frequency: 'monthly', anchorDate: null, query: 'date <= 2026-12-10' }, '2026-11-10')).toBe('2026-12-10');
    expect(nextDue({ frequency: 'monthly', anchorDate: null, query: 'date < 2026-12-02' }, '2026-11-10')).toBeNull();
    expect(nextDue({ frequency: 'monthly', anchorDate: null }, '2026-11-10')).toBe('2026-12-10');
  });

  it('reads the dates a query is limited to, and adds them', () => {
    expect(dateBounds('payee ~ gym and date >= 2026-01-01 and date < 2026-07-01')).toEqual({ from: '2026-01-01', to: '2026-06-30' });
    expect(
      dateBounds('date > 2026-01-01 and date <= 2026-03-01 and date <= 2026-02-01 and date > 2025-01-01 and date < 2026-05-01'),
    ).toEqual({
      from: '2026-01-02',
      to: '2026-02-01',
    });
    expect(dateBounds('date = 2026-05-05 and date != 2026-05-06 and amount > 3')).toEqual({ from: '2026-05-05', to: '2026-05-05' });
    // Not every match has to meet a limit inside or or not, nor can a query that doesn't read.
    expect(dateBounds('payee ~ a or date >= 2026-01-01')).toEqual({ from: null, to: null });
    expect(dateBounds('not date >= 2026-01-01')).toEqual({ from: null, to: null });
    expect(dateBounds('payee =')).toEqual({ from: null, to: null });
    expect(dateBounds('')).toEqual({ from: null, to: null });
    expect(boundedQuery('payee ~ a', '2026-01-01', '2026-02-01')).toBe('payee ~ a and date >= 2026-01-01 and date <= 2026-02-01');
    expect(boundedQuery('payee ~ a or payee ~ b', null, '2026-02-01')).toBe('(payee ~ a or payee ~ b) and date <= 2026-02-01');
    // An order says nothing about what matches, and dates can't follow it.
    expect(boundedQuery('payee ~ a order by amount desc', null, '2026-02-01')).toBe('payee ~ a and date <= 2026-02-01');
    expect(boundedQuery('order by amount', null, '2026-02-01')).toBe('date <= 2026-02-01');
    expect(boundedQuery('payee =', '2026-01-01', null)).toBe('(payee =) and date >= 2026-01-01');
    expect(boundedQuery('', '2026-01-01', null)).toBe('date >= 2026-01-01');
    expect(boundedQuery('payee ~ a', null, null)).toBe('payee ~ a');
  });

  it('turns a match into a transfer, unless it is already in the account it would go to', () => {
    const cash = { ...rule('atm', TRANSFER_CATEGORY_ID, [londis]), transferAccountId: 'cash' };
    expect(automate(tx(), [cash], [])).toEqual({
      payee: null,
      memo: null,
      categoryId: TRANSFER_CATEGORY_ID,
      recurringId: null,
      transferAccountId: 'cash',
    });
    expect(automate(tx({ accountId: 'cash' }), [cash], [])).toEqual({
      payee: null,
      memo: null,
      categoryId: null,
      recurringId: null,
      transferAccountId: null,
    });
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
