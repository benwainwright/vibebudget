import { describe, expect, it } from 'bun:test';
import { isQueryMatch, type Searchable } from '#src/query/match.ts';
import type { QueryNode } from '#src/query/nodes.ts';
import { parseQuery } from '#src/query/parse.ts';

const names = {
  accounts: new Map([['acc-1', 'Current']]),
  categories: new Map([
    ['groceries', 'Groceries'],
    ['fun', 'Fun'],
  ]),
};

const item = (overrides: Partial<Searchable> = {}): Searchable => ({
  accountId: 'acc-1',
  date: '2026-12-14',
  amount: -2599,
  payee: 'LONDIS 1234',
  memo: 'Card payment',
  note: 'milk',
  tags: ['shop'],
  categoryId: 'groceries',
  ...overrides,
});

const query = (text: string): QueryNode | null => {
  const parsed = parseQuery(text);
  if (!parsed.ok) {
    throw new Error(parsed.error.message);
  }
  return parsed.query;
};
const isMatch = (text: string, overrides: Partial<Searchable> = {}) => isQueryMatch({ query: query(text), item: item(overrides), names });

describe('isQueryMatch', () => {
  it('matches text fields every way, a negative one only when nothing matches', () => {
    expect(isMatch('londis')).toBe(true);
    expect(isMatch('card')).toBe(true);
    expect(isMatch('tesco')).toBe(false);
    expect(isMatch('payee = "londis  1234"')).toBe(true);
    expect(isMatch('payee != "londis 1234"')).toBe(false);
    expect(isMatch('payee ^ lon')).toBe(true);
    expect(isMatch('payee ~ 1234')).toBe(true);
    expect(isMatch('payee !~ 1234')).toBe(false);
    expect(isMatch('payee ~~ londsi')).toBe(true);
    expect(isMatch('memo = "card payment"')).toBe(true);
    expect(isMatch('text ~ card and text !~ tesco')).toBe(true);
    expect(isMatch('note = milk')).toBe(true);
    expect(isMatch('tag = shop')).toBe(true);
    const bare: Searchable = { accountId: 'acc-1', date: '2026-12-14', amount: -2599, payee: 'LONDIS 1234', memo: '' };
    const isBareMatch = (text: string) => isQueryMatch({ query: query(text), item: bare, names });
    expect(isBareMatch('note = milk')).toBe(false);
    expect(isBareMatch('tag = shop')).toBe(false);
    expect(isBareMatch('category = groceries')).toBe(false);
    expect(isBareMatch('category = none')).toBe(true);
    expect(isMatch('account = current')).toBe(true);
    expect(isMatch('account = current', { accountId: 'gone' })).toBe(false);
    expect(isMatch('account = all')).toBe(true);
    expect(isMatch('account in [All]')).toBe(true);
    expect(isMatch('account != all')).toBe(false);
    expect(isMatch('account ~ all')).toBe(false);
  });

  it('finds fields with nothing in them, or something', () => {
    const blank: Searchable = { accountId: 'acc-1', date: '2026-12-14', amount: -2599, payee: '', memo: ' ' };
    const full = item({ recurringId: 's1' });
    const tagged = { ...names, payeeTags: new Map([['LONDIS 1234', ['corner shops']]]) };
    const found = (text: string) => [blank, full].map((each) => isQueryMatch({ query: query(text), item: each, names: tagged }));
    for (const field of ['payee', 'memo', 'text', 'note', 'tag', 'payee.tag', 'category', 'schedule']) {
      expect({ field, empty: found(`${field} is empty`), full: found(`${field} is not empty`) }).toEqual({
        field,
        empty: [true, false],
        full: [false, true],
      });
    }
    expect(isMatch('note is empty', { note: '' })).toBe(true);
    expect(isMatch('category is empty', { categoryId: null })).toBe(true);
    expect(isMatch('category is empty', { categoryId: 'deleted' })).toBe(false);
    expect(isMatch('payee is empty', { payee: '', splits: [{ categoryId: 'fun', payee: 'Butcher' }] })).toBe(false);
  });

  it('matches categories by name, split ones included, and none for no category', () => {
    expect(isMatch('category = groceries')).toBe(true);
    expect(isMatch('category = none')).toBe(false);
    expect(isMatch('category != none')).toBe(true);
    expect(isMatch('category = none', { categoryId: null })).toBe(true);
    expect(isMatch('category ~ none', { categoryId: null })).toBe(false);
    expect(isMatch('category = fun', { categoryId: 'split', splits: [{ categoryId: 'fun' }] })).toBe(true);
    expect(isMatch('category != fun', { categoryId: 'deleted' })).toBe(true);
  });

  it('compares amounts by size, the direction, dates and days', () => {
    expect(isMatch('amount = 25.99')).toBe(true);
    expect(isMatch('amount != 25.99')).toBe(false);
    expect(isMatch('amount > 25')).toBe(true);
    expect(isMatch('amount >= 26')).toBe(false);
    expect(isMatch('amount < 26')).toBe(true);
    expect(isMatch('amount <= 25')).toBe(false);
    expect(isMatch('direction = out')).toBe(true);
    expect(isMatch('direction = in', { amount: 100 })).toBe(true);
    expect(isMatch('direction != in', { amount: 0 })).toBe(true);
    expect(isMatch('date >= 2026-12-01 and date < 2027-01-01')).toBe(true);
    expect(isMatch('day = 14')).toBe(true);
    expect(isMatch('not day = 14 or londis')).toBe(true);
  });
});

const isLinkedMatch = (recurringId: string | null, text: string) =>
  isQueryMatch({
    query: query(text),
    item: item({ recurringId }),
    names: {
      ...names,
      schedules: new Map([
        ['s1', 'Rent'],
        ['s2', 'None of that'],
      ]),
    },
  });

describe('matching the schedule a transaction is linked to', () => {
  it('reads none as no schedule only for is and isn’t', () => {
    expect([isLinkedMatch(null, 'schedule = none'), isLinkedMatch('s1', 'schedule = none')]).toEqual([true, false]);
    expect([isLinkedMatch(null, 'schedule != none'), isLinkedMatch('s1', 'schedule != none')]).toEqual([false, true]);
    expect([
      isLinkedMatch(null, 'schedule ~ none'),
      isLinkedMatch('s1', 'schedule ~ none'),
      isLinkedMatch('s2', 'schedule ~ none'),
    ]).toEqual([false, false, true]);
  });
});
