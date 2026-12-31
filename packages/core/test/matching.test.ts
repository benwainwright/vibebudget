import { describe, expect, it } from 'bun:test';
import {
  automate,
  createAutomator,
  formatBoundedQuery,
  type Condition,
  convertConditionsToQuery,
  isRecognised,
  type Matchable,
  findNextDue,
  listOccurrences,
  payDays,
  type RecurringTransaction,
  type Rule,
  listTargetDates,
  TRANSFER_CATEGORY_ID,
} from '#src/index.ts';
import { simpleSchedule, today } from './support/fixtures.ts';

const tx = (overrides: Partial<Matchable> = {}): Matchable => ({
  accountId: 'acc-1',
  date: '2026-12-14',
  amount: -2599,
  payee: 'LONDIS 1234 LONDON',
  memo: 'Card payment',
  ...overrides,
});

const rule = ({
  id,
  categoryId,
  conditions,
  enabled = true,
}: {
  id: string;
  categoryId: string;
  conditions: Condition[];
  enabled?: boolean;
}): Rule => ({
  id,
  name: id,
  sortOrder: 0,
  enabled,
  query: convertConditionsToQuery(conditions, (id) => id),
  categoryId,
  transferAccountId: null,
  payee: null,
  memo: null,
});

const memo = ({ id, query, text, extra = {} }: { id: string; query: string; text: string | null; extra?: Partial<Rule> }): Rule => ({
  ...rule({ id, categoryId: '', conditions: [] }),
  categoryId: null,
  query,
  memo: text,
  ...extra,
});

const series = ({
  id,
  categoryId,
  conditions,
}: {
  id: string;
  categoryId: string | null;
  conditions: Condition[];
}): RecurringTransaction => ({
  id,
  name: id,
  nextDate: null,
  frequency: 'monthly',
  categoryId,
  query: convertConditionsToQuery(conditions, (id) => id),
  sortOrder: 0,
  amount: null,
  anchorDate: null,
  isSalary: false,
});

describe('automate', () => {
  const londis: Condition = { type: 'text', field: 'payee', operator: 'fuzzy', value: 'londis' };

  const small: Condition = { type: 'amount', direction: 'outflow', min: null, max: 1000 };

  it('uses the first enabled rule that matches', () => {
    const rules = [
      rule({ id: 'off', categoryId: 'x', conditions: [londis], enabled: false }),
      rule({ id: 'small', categoryId: 'snacks', conditions: [londis, small] }),
      rule({ id: 'shop', categoryId: 'groceries', conditions: [londis] }),
    ];
    expect(automate({ transaction: tx(), rules, recurring: [] })).toEqual({
      payee: null,
      memo: null,
      categoryId: 'groceries',
      recurringId: null,
      transferAccountId: null,
    });
    expect(automate({ transaction: tx({ amount: -500 }), rules, recurring: [] })).toEqual({
      payee: null,
      memo: null,
      categoryId: 'snacks',
      recurringId: null,
      transferAccountId: null,
    });
    expect(automate({ transaction: tx({ payee: 'Tesco' }), rules, recurring: [] })).toEqual({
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
      ...rule({ id: 'rename', categoryId: 'x', conditions: [{ type: 'text', field: 'payee', operator: 'is', value: 'TESCO STORES 123' }] }),
      categoryId: null,
      payee: 'Tesco',
    };
    const off = { ...rename, id: 'off', enabled: false, payee: 'Nope' };
    const rules = [off, rename, rule({ id: 'food', categoryId: 'groceries', conditions: [tesco] })];
    expect(automate({ transaction: tx({ payee: 'TESCO STORES 123' }), rules, recurring: [] })).toEqual({
      payee: 'Tesco',
      memo: null,
      categoryId: 'groceries',
      recurringId: null,
      transferAccountId: null,
    });
    expect(
      automate({
        transaction: tx({ payee: 'TESCO STORES 123' }),
        rules,
        recurring: [series({ id: 'shop', categoryId: 'bills', conditions: [tesco] })],
      }),
    ).toEqual({
      payee: 'Tesco',
      memo: null,
      categoryId: 'bills',
      recurringId: 'shop',
      transferAccountId: null,
    });

    expect(automate({ transaction: tx({ payee: 'TESCO STORES 123' }), rules: [rename], recurring: [] })).toEqual({
      payee: 'Tesco',
      memo: null,
      categoryId: null,
      recurringId: null,
      transferAccountId: null,
    });
  });

  it('sets the category of a rule that also renames, by the bank’s name', () => {
    const both = {
      ...rule({
        id: 'eats',
        categoryId: 'junk',
        conditions: [{ type: 'text', field: 'payee', operator: 'fuzzy', value: 'Abm Catering LTD - Zen' }],
      }),
      payee: 'Eats (Bet365)',
    };
    expect(automate({ transaction: tx({ payee: 'Abm Catering LTD - Zen' }), rules: [both], recurring: [] })).toMatchObject({
      payee: 'Eats (Bet365)',
      categoryId: 'junk',
    });
  });

  it('sets the memo from the first rule that matches and sets one, whatever sets the category', () => {
    const londis1 = tx({ memo: 'REF 123' });
    const rules = [
      memo({ id: 'off', query: 'memo ~ ref', text: 'Off', extra: { enabled: false } }),
      memo({ id: 'rename', query: 'payee ~ londis', text: null, extra: { payee: 'Corner shop' } }),
      memo({ id: 'first', query: 'payee = "Corner shop" and memo ~ ref', text: 'Milk run' }),
      memo({ id: 'second', query: 'memo ~ ref', text: 'Too late' }),
    ];
    expect(
      automate({ transaction: londis1, rules, recurring: [series({ id: 'weekly', categoryId: 'bills', conditions: [londis] })] }),
    ).toEqual({
      payee: 'Corner shop',
      memo: 'Milk run',
      categoryId: 'bills',
      recurringId: 'weekly',
      transferAccountId: null,
    });

    for (const query of ['memo = "Milk run"', 'memo ~ ref', 'payee = "Corner shop" and memo ~ ref', 'payee ~ londis and memo ~ ref']) {
      expect(
        automate({
          transaction: londis1,
          rules: [...rules, memo({ id: 'c', query, text: null, extra: { categoryId: 'food' } })],
          recurring: [],
        }).categoryId,
      ).toBe('food');
    }

    expect(automate({ transaction: londis1, rules: [memo({ id: 'clear', query: 'memo ~ ref', text: '' })], recurring: [] })).toMatchObject({
      payee: null,
      memo: '',
    });
  });

  it('lets a recurring transaction claim a match, and its category beats the rules', () => {
    const rules = [rule({ id: 'shop', categoryId: 'groceries', conditions: [londis] })];
    expect(
      automate({ transaction: tx(), rules, recurring: [series({ id: 'weekly-shop', categoryId: 'bills', conditions: [londis] })] }),
    ).toEqual({
      payee: null,
      memo: null,
      categoryId: 'bills',
      recurringId: 'weekly-shop',
      transferAccountId: null,
    });
    expect(
      automate({ transaction: tx(), rules, recurring: [series({ id: 'weekly-shop', categoryId: null, conditions: [londis] })] }),
    ).toEqual({
      payee: null,
      memo: null,
      categoryId: 'groceries',
      recurringId: 'weekly-shop',
      transferAccountId: null,
    });
  });

  it('only matches a recurring transaction from the first date in its query', () => {
    const fromJan = { ...series({ id: 'rent', categoryId: 'bills', conditions: [londis] }) };
    fromJan.query = formatBoundedQuery({ query: fromJan.query, from: '2027-01-01', to: null });
    expect(automate({ transaction: tx(), rules: [], recurring: [fromJan] }).recurringId).toBeNull();
    expect(automate({ transaction: tx({ date: '2027-01-02' }), rules: [], recurring: [fromJan] }).recurringId).toBe('rent');
  });

  it('stops at the last date in a schedule’s query', () => {
    const ends = { ...series({ id: 'loan', categoryId: 'bills', conditions: [londis] }) };
    ends.query = formatBoundedQuery({ query: ends.query, from: null, to: '2026-12-10' });
    expect(automate({ transaction: tx({ date: '2026-12-10' }), rules: [], recurring: [ends] }).recurringId).toBe('loan');
    expect(automate({ transaction: tx({ date: '2026-12-11' }), rules: [], recurring: [ends] }).recurringId).toBeNull();
    const monthly = { frequency: 'monthly' as const, anchorDate: '2026-10-10', query: 'date <= 2026-12-10' };
    expect(listOccurrences({ schedule: monthly, from: '2026-10-01', to: '2027-03-01' })).toEqual([
      '2026-10-10',
      '2026-11-10',
      '2026-12-10',
    ]);
    expect(findNextDue(monthly, '2026-11-10')).toBe('2026-12-10');
    expect(findNextDue(monthly, '2026-12-10')).toBeNull();
    expect(findNextDue({ frequency: 'monthly', anchorDate: null, query: 'date <= 2026-12-10' }, '2026-11-10')).toBe('2026-12-10');
    expect(findNextDue({ frequency: 'monthly', anchorDate: null, query: 'date < 2026-12-02' }, '2026-11-10')).toBeNull();
    expect(findNextDue({ frequency: 'monthly', anchorDate: null }, '2026-11-10')).toBe('2026-12-10');
  });

  it('turns a match into a transfer, unless it is already in the account it would go to', () => {
    const cash = { ...rule({ id: 'atm', categoryId: TRANSFER_CATEGORY_ID, conditions: [londis] }), transferAccountId: 'cash' };
    expect(automate({ transaction: tx(), rules: [cash], recurring: [] })).toEqual({
      payee: null,
      memo: null,
      categoryId: TRANSFER_CATEGORY_ID,
      recurringId: null,
      transferAccountId: 'cash',
    });
    expect(automate({ transaction: tx({ accountId: 'cash' }), rules: [cash], recurring: [] })).toEqual({
      payee: null,
      memo: null,
      categoryId: null,
      recurringId: null,
      transferAccountId: null,
    });
  });
});

const pay = (id: string, anchorDate: string) => simpleSchedule(id, { isSalary: true, anchorDate, amount: 1 });

const paid = (amount: number) => ({ accountId: 'a', date: '2026-12-12', amount, payee: 'Gym', memo: '' });

const ruleWith = (id: string, fields: object) =>
  ({
    id,
    enabled: true,
    query: 'payee ~ tesco',
    payee: null,
    memo: null,
    categoryId: null,
    transferAccountId: null,
    sortOrder: 0,
    ...fields,
  }) as never;

describe('schedules and rules', () => {
  it('puts pay days in order when two salaries come', () => {
    expect(payDays({ schedules: [pay('b', '2026-12-28'), pay('a', '2026-12-18')], from: today, to: '2026-12-31' })).toEqual([
      '2026-12-18',
      '2026-12-28',
    ]);
  });

  it('keeps a first payment with its own date inside the days asked for', () => {
    const late = { frequency: 'monthly' as const, anchorDate: '2026-12-10', nextDate: '2027-01-14' };
    expect(listOccurrences({ schedule: late, from: '2026-11-01', to: '2026-12-09' })).toEqual([]);
    expect(listOccurrences({ schedule: late, from: '2026-12-10', to: '2027-01-14' })).toEqual(['2026-12-10', '2027-01-14']);
  });

  it('recognises a changed payment by its new amount, up to a tenth out, only when there’s a usual one', () => {
    const change = { due: '2026-12-10', date: '2026-12-12', amount: -2000, splits: [] };
    const gym = simpleSchedule('Gym', { amount: -1000, query: 'payee = Gym and amount = 10', changes: [change] });
    expect(isRecognised({ schedule: gym, transaction: paid(-2200) })).toBe(true);
    expect(isRecognised({ schedule: gym, transaction: paid(-2201) })).toBe(false);
    expect(isRecognised({ schedule: { ...gym, changes: [{ ...change, amount: null }] }, transaction: paid(-2000) })).toBe(false);
  });

  it('renames with the first rule that both renames and matches', () => {
    const shop = { accountId: 'a', date: today, amount: -100, payee: 'TESCO 123', memo: '' };
    const rules = [
      ruleWith('memo', { memo: 'Food' }),
      ruleWith('other', { payee: 'Shell', query: 'payee ~ shell' }),
      ruleWith('name', { payee: 'Tesco' }),
    ];
    expect(automate({ transaction: shop, rules, recurring: [] })).toMatchObject({ payee: 'Tesco', memo: 'Food' });
  });

  it('gives target dates only up to the day asked for, over many years', () => {
    const rule = { kind: 'custom' as const, dueDate: '2027-03-31', repeat: false, every: 1, unit: 'month' as const };
    expect(listTargetDates({ rule, start: '2026-12-01', to: '2026-12-31' })).toEqual([]);
    expect(
      listTargetDates({ rule: { ...rule, kind: 'yearly', repeat: true, unit: 'year' }, start: '2036-01-01', to: '2036-12-31' }),
    ).toEqual(['2036-03-31']);
    expect(listTargetDates({ rule: { ...rule, repeat: true }, start: '2029-02-01', to: '2029-04-30' })).toEqual([
      '2029-02-28',
      '2029-03-31',
      '2029-04-30',
    ]);
  });
});

const within = (query: string) =>
  listOccurrences({ schedule: simpleSchedule('Gym', { anchorDate: '2026-10-05', query }), from: '2026-11-01', to: '2027-01-31' });

describe('when a schedule’s query stops', () => {
  it('expects nothing after that, nor after the days asked for', () => {
    expect(within('gym and date <= 2026-12-31')).toEqual(['2026-11-05', '2026-12-05']);
    expect(within('gym and date <= 2027-12-31')).toEqual(['2026-11-05', '2026-12-05', '2027-01-05']);
    expect(within('gym')).toEqual(['2026-11-05', '2026-12-05', '2027-01-05']);
  });
});

const monthly = (query: string): RecurringTransaction => ({
  id: 's',
  name: 's',
  frequency: 'monthly',
  categoryId: null,
  query,
  sortOrder: 0,
  amount: -1000,
  anchorDate: '2026-12-01',
  nextDate: null,
  isSalary: false,
});

describe('canChangeTransfer', () => {
  const transfer = { payee: 'Transfer', originalPayee: 'Savings pot', memo: '' };
  const renaming = { ...memo({ id: 'rename', query: 'payee ~ savings', text: null }), payee: 'Rainy day' };
  it.each([
    { what: 'a schedule that could match', rules: [], recurring: [monthly('payee ~ savings and amount = 5')], can: true },
    { what: 'a schedule for something else', rules: [], recurring: [monthly('payee ~ rent')], can: false },
    { what: 'a schedule for what a rule renames it to', rules: [renaming], recurring: [monthly('payee = "Rainy day"')], can: true },
    { what: 'a rule that sets its memo', rules: [memo({ id: 'm', query: 'payee ~ savings', text: 'Saved' })], recurring: [], can: true },
    { what: 'a rule that sets another memo', rules: [memo({ id: 'm', query: 'payee ~ rent', text: 'Rent' })], recurring: [], can: false },
    { what: 'a rule that only renames', rules: [renaming], recurring: [], can: false },
    {
      what: 'a rule that’s off',
      rules: [memo({ id: 'm', query: 'payee ~ savings', text: 'Saved', extra: { enabled: false } })],
      recurring: [],
      can: false,
    },
  ])('is $can for $what', ({ rules, recurring, can }) => {
    expect(createAutomator({ rules, recurring }).canChangeTransfer(transfer)).toBe(can);
  });

  it('goes by the bank’s name too', () => {
    const { canChangeTransfer } = createAutomator({ rules: [], recurring: [monthly('payee ~ monzo')] });
    expect(canChangeTransfer({ ...transfer, bankPayee: 'MONZO SAVINGS' })).toBe(true);
  });
});
