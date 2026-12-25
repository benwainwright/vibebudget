import { describe, expect, it } from 'vitest';
import { matchesQuery, parseQuery, type QueryNode, type Searchable } from './index.ts';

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
  if (!parsed.ok) throw new Error(parsed.error.message);
  return parsed.query;
};
const matches = (text: string, overrides: Partial<Searchable> = {}) => matchesQuery(query(text), item(overrides), names);

describe('matchesQuery', () => {
  it('matches text fields every way, a negative one only when nothing matches', () => {
    expect(matches('londis')).toBe(true);
    expect(matches('card')).toBe(true);
    expect(matches('tesco')).toBe(false);
    expect(matches('payee = "londis  1234"')).toBe(true);
    expect(matches('payee != "londis 1234"')).toBe(false);
    expect(matches('payee ^ lon')).toBe(true);
    expect(matches('payee ~ 1234')).toBe(true);
    expect(matches('payee !~ 1234')).toBe(false);
    expect(matches('payee ~~ londsi')).toBe(true);
    expect(matches('memo = "card payment"')).toBe(true);
    expect(matches('text ~ card and text !~ tesco')).toBe(true);
    expect(matches('note = milk')).toBe(true);
    expect(matches('note = milk', { note: undefined })).toBe(false);
    expect(matches('tag = shop')).toBe(true);
    expect(matches('tag = shop', { tags: undefined })).toBe(false);
    expect(matches('account = current')).toBe(true);
    expect(matches('account = current', { accountId: 'gone' })).toBe(false);
  });

  it('matches categories by name, split ones included, and none for no category', () => {
    expect(matches('category = groceries')).toBe(true);
    expect(matches('category = none')).toBe(false);
    expect(matches('category != none')).toBe(true);
    expect(matches('category = none', { categoryId: null })).toBe(true);
    expect(matches('category ~ none', { categoryId: null })).toBe(false);
    expect(matches('category = fun', { categoryId: 'split', splits: [{ categoryId: 'fun' }] })).toBe(true);
    expect(matches('category != fun', { categoryId: 'deleted' })).toBe(true);
  });

  it('compares amounts by size, the direction, dates and days', () => {
    expect(matches('amount = 25.99')).toBe(true);
    expect(matches('amount != 25.99')).toBe(false);
    expect(matches('amount > 25')).toBe(true);
    expect(matches('amount >= 26')).toBe(false);
    expect(matches('amount < 26')).toBe(true);
    expect(matches('amount <= 25')).toBe(false);
    expect(matches('direction = out')).toBe(true);
    expect(matches('direction = in', { amount: 100 })).toBe(true);
    expect(matches('direction != in', { amount: 0 })).toBe(true);
    expect(matches('date >= 2026-12-01 and date < 2027-01-01')).toBe(true);
    expect(matches('day = 14')).toBe(true);
    expect(matches('not day = 14 or londis')).toBe(true);
  });
});
