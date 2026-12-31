import { describe, expect, it } from 'bun:test';
import { findDateBounds, parseRuleStatement, getSimilarPayments } from '#src/index.ts';
import { completeQuery, highlightQuery, quoteValue } from '#src/query/complete.ts';
import { listOperatorsFor, tokenize } from '#src/query/language.ts';
import { isQueryMatch, isQueryTextMatch, type Searchable } from '#src/query/match.ts';
import type { QueryNode } from '#src/query/nodes.ts';
import { parseQuery, withOrder } from '#src/query/parse.ts';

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
const error = (text: string) => {
  const parsed = parseQuery(text);
  return parsed.ok ? null : parsed.error;
};

describe('helpers', () => {
  it('lists the operators a field can use', () => {
    expect(listOperatorsFor('payee')).toContain('~~');
    expect(listOperatorsFor('amount')).toContain('>=');
    expect(listOperatorsFor('direction')).toEqual(['=', '!=', 'in']);
    expect(listOperatorsFor('settled')).toEqual(['=', '!=']);
  });

  it('quotes a value only when it needs it', () => {
    expect(quoteValue('Tesco')).toBe('Tesco');
    expect(quoteValue('Bee Barbers')).toBe('"Bee Barbers"');
    expect(quoteValue('and')).toBe('"and"');
    expect(quoteValue('')).toBe('""');
    expect(quoteValue('say "hi"')).toBe(String.raw`"say \"hi\""`);
  });
});

const at = (text: string) => completeQuery(text, text.length);

const roles = (text: string) => highlightQuery(text).map((part) => `${text.slice(part.start, part.end)}:${part.role}`);

describe('lists, order and the newer fields', () => {
  it('matches the tags its payee has, or a split part’s payee has', () => {
    const tagged = {
      ...names,
      payeeTags: new Map([
        ['LONDIS 1234', ['shop']],
        ['Cafe', ['cafe']],
      ]),
    };
    const isTaggedMatch = (text: string, overrides: Partial<Searchable> = {}) =>
      isQueryMatch({ query: query(text), item: item(overrides), names: tagged });
    expect(isTaggedMatch('payee.tag = shop')).toBe(true);
    expect(isTaggedMatch('payee.tag = cafe')).toBe(false);
    expect(isTaggedMatch('payee.tag = cafe', { splits: [{ categoryId: 'fun', payee: 'Cafe' }] })).toBe(true);
    expect(isTaggedMatch('payee.tag != shop', { payee: 'Nowhere' })).toBe(true);

    expect(isMatch('payee.tag = shop')).toBe(false);
  });

  const all = { ...names, schedules: new Map([['s1', 'Rent']]) };
  const hasMatch = (text: string, overrides: Partial<Searchable> = {}) =>
    isQueryMatch({ query: query(text), item: item(overrides), names: all });

  it('reads a list after in, where brackets and commas mean nothing elsewhere', () => {
    expect(tokenize('a [b, c] in [x, "y z"]').map((token) => token.kind)).toEqual([
      'word',
      'word',
      'word',
      'word',
      'list-open',
      'word',
      'comma',
      'string',
      'list-close',
    ]);
    expect(query('category in [Fun, groceries]')).toEqual({ type: 'in', field: 'category', values: ['Fun', 'groceries'] });
    expect(hasMatch('category in [Fun, groceries]')).toBe(true);
    expect(hasMatch('category in [Fun]')).toBe(false);
    expect(hasMatch('amount in [1, 25.99]')).toBe(true);
    expect(hasMatch('category in [none]', { categoryId: null })).toBe(true);
    expect(error('category in Fun')?.message).toBe('Expected [ to start the list');
    expect(error('category in [Fun Rent]')?.message).toBe('Expected , or ] in the list');
    expect(error('category in [Fun,')?.message).toBe('Expected a value for category after ,');
    expect(error('amount in [lots]')?.message).toBe('Expected an amount for amount, like 12.50');
    expect(error('settled in [yes]')?.message).toBe('settled can’t use in');
  });

  it('matches schedules, months, settled and split, and payees of split parts', () => {
    expect(hasMatch('schedule = rent', { recurringId: 's1' })).toBe(true);
    expect(hasMatch('schedule = none')).toBe(true);
    expect(hasMatch('schedule != none', { recurringId: 's1' })).toBe(true);
    expect(hasMatch('schedule ~ old', { recurringId: 'old-id' })).toBe(true);
    expect(hasMatch('schedule = rent')).toBe(false);
    expect(isQueryMatch({ query: query('schedule = s1'), item: item({ recurringId: 's1' }), names })).toBe(true);
    expect(hasMatch('month = 2026-12 and month > 2026-11')).toBe(true);
    expect(error('month = 2026-13')?.message).toBe('Expected a month for month, like 2026-12 or last month');
    expect(hasMatch('settled = yes')).toBe(true);
    expect(hasMatch('settled = no', { pending: true })).toBe(true);
    expect(hasMatch('settled = true and split = false')).toBe(true);
    expect(error('settled = maybe')?.message).toBe('Expected yes or no for settled');
    const split = { categoryId: 'split', splits: [{ categoryId: 'fun', payee: 'Cinema' }, { categoryId: 'groceries' }] };
    expect(hasMatch('split = yes and payee = cinema and category = fun', split)).toBe(true);
    expect(hasMatch('cinema', split)).toBe(true);
    expect(hasMatch('text ~ cinema', split)).toBe(true);
  });

  it('matches transfers, or leaves them out', () => {
    const moved = { categoryId: 'transfer', payee: 'Transfer' };
    expect(hasMatch('transfer = yes', moved)).toBe(true);
    expect(hasMatch('transfer = no', moved)).toBe(false);
    expect(hasMatch('transfer = no')).toBe(true);
    expect(hasMatch('transfer = no', { categoryId: null })).toBe(true);
    expect(query('transfer')).toEqual({ type: 'text', value: 'transfer' });
    expect(error('transfer = Savings')?.message).toBe('Expected yes or no for transfer');
  });

  it('orders by a column, either way, after the query or on its own', () => {
    expect(parseQuery('payee ~ x order by amount desc')).toMatchObject({ ok: true, order: { field: 'amount', direction: 'desc' } });
    expect(parseQuery('order by Payee')).toEqual({ ok: true, query: null, order: { field: 'payee', direction: 'asc' } });

    expect(query('order')).toEqual({ type: 'text', value: 'order' });
    expect(error('order by tag')?.message).toBe('Expected date, account, payee, category, memo, note, amount to order by');
    expect(error('order by')?.message).toBe('Expected date, account, payee, category, memo, note, amount to order by');
    expect(error('order by date up')?.message).toBe('Didn’t expect up');
    expect(withOrder('payee ~ x order by date', { field: 'amount', direction: 'desc' })).toBe('payee ~ x order by amount desc');
    expect(withOrder('', { field: 'date', direction: 'asc' })).toBe('order by date asc');
    expect(withOrder('payee ~ x  order by date', null)).toBe('payee ~ x');
    expect(isQueryTextMatch({ text: 'order by date', item: item() })).toBe(false);
  });

  it('colours lists, order and errors after them', () => {
    expect(roles('category in [Fun, "Eating out"] order by date desc x')).toEqual([
      'category:field',
      'in:operator',
      '[:bracket',
      'Fun:value',
      ',:bracket',
      '"Eating out":value',
      ']:bracket',
      'order:keyword',
      'by:keyword',
      'date:field',
      'desc:keyword',
      'x:error',
    ]);
    expect(roles('order by tag up')).toEqual(['order:keyword', 'by:keyword', 'tag:error', 'up:error']);
    expect(roles('order bye')).toEqual(['order:text', 'bye:text']);
    expect(roles('payee = "x')).toEqual(['payee:field', '=:operator', '"x:error']);
    expect(roles('category in ["x')).toEqual(['category:field', 'in:operator', '[:bracket', '"x:error']);
    expect(roles('x ! "y')).toEqual(['x:text', '!:error', '"y:error']);
    expect(roles('= )')).toEqual(['=:error', '):bracket']);
    expect(roles('x in [a]')).toEqual(['x:text', 'in:text', '[:error', 'a:text', ']:bracket']);
  });

  it('suggests what goes in a list, and order by', () => {
    expect(at('category in ')).toMatchObject({ expect: 'list' });
    expect(at('category in [')).toMatchObject({ expect: 'value', field: 'category', inList: true });
    expect(at('category in [Fu')).toMatchObject({ expect: 'value', field: 'category', inList: true, prefix: 'Fu' });
    expect(at('category in [Fun')).toMatchObject({ expect: 'value', prefix: 'Fun' });
    expect(at('category in [Fun ')).toMatchObject({ expect: 'list-next' });
    expect(at('category in [Fun, ')).toMatchObject({ expect: 'value', inList: true });
    expect(at('category in [Fun] ')).toMatchObject({ expect: 'next' });
    expect(at('payee ~ x order ')).toMatchObject({ expect: 'by' });
    expect(at('order by ')).toMatchObject({ expect: 'order-field' });
    expect(at('order by date ')).toMatchObject({ expect: 'direction' });
    expect(at('order by date desc ')).toMatchObject({ expect: 'end' });
  });
});

const canRead = (query: string) => parseQuery(query).ok;

describe('queries', () => {
  const item = { accountId: 'a', date: '2026-12-10', amount: -1000, payee: 'Shop', memo: '', categoryId: null, recurringId: null };
  const names = {
    accounts: new Map([['a', 'Current']]),
    categories: new Map([['food', 'Food']]),
    schedules: new Map([['s', 'Gym']]),
  };
  const isMatch = (query: string, fields: object = {}) => isQueryTextMatch({ text: query, item: { ...item, ...fields }, names });

  it('draws the line exactly at the amount', () => {
    expect(['amount < 10', 'amount > 10', 'amount <= 10', 'amount >= 10'].map((query) => isMatch(query))).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(['amount < 10.01', 'amount > 9.99', 'amount <= 9.99', 'amount >= 10.01'].map((query) => isMatch(query))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('finds what a transfer came with, and says what has no category or schedule', () => {
    expect(isMatch('payee = Joe', { payee: 'Transfer', originalPayee: 'Joe' })).toBe(true);
    expect(isMatch('schedule = none')).toBe(true);
    expect(isMatch('schedule = none', { recurringId: 's' })).toBe(false);
    expect(isMatch('schedule != none', { recurringId: 's' })).toBe(true);
    expect(isMatch('schedule != none')).toBe(false);
    expect(isMatch('category != none')).toBe(false);
    expect(isMatch('category != none', { categoryId: 'food' })).toBe(true);

    expect(isMatch('category ~ none')).toBe(false);
    expect(isMatch('schedule ~ none')).toBe(false);

    expect(isMatch('category ^ ""')).toBe(false);
  });

  it('takes a whole value or none of it', () => {
    expect(['day = 1', 'day = 31', 'month = 2026-10', 'amount = 1,234.5'].map((query) => canRead(query))).toEqual([true, true, true, true]);
    expect(
      [
        'day = 0',
        'day = 123',
        'day = "x1"',
        'day = "1x"',
        'month = 12026-10',
        'month = 2026-101',
        'month = 2026-1a',
        'date = 2026-12-011',
      ].map((query) => canRead(query)),
    ).toEqual([false, false, false, false, false, false, false, false]);
    expect(
      ['amount = 12x', 'amount = x12', 'amount = 1.234', 'date = "last 3 weeks ago"', 'date = "last"'].map((query) => canRead(query)),
    ).toEqual([false, false, false, false, false]);
    expect(
      ['date = " last 12 weeks "', 'date = last 12 weeks', 'date = next week', 'date >= tomorrow', 'date = yesterday'].map((query) =>
        canRead(query),
      ),
    ).toEqual([true, true, true, true, true]);
  });

  it('points at the order by that a rule can’t have', () => {
    const text = 'set category = x where payee ~ a order by date';
    expect(parseRuleStatement(text)).toMatchObject({ ok: false, error: { start: text.indexOf('order'), end: text.indexOf('order') + 5 } });
  });
});

describe('queries, at their edges', () => {
  it('takes the latest of several first days', () => {
    expect(findDateBounds('date >= 2026-12-01 and date >= 2026-12-10 and date <= 2026-12-31 and date <= 2026-12-20')).toEqual({
      from: '2026-12-10',
      to: '2026-12-20',
    });
  });

  it('writes one for payments like some seen, from the smallest to the largest, whichever way they go', () => {
    expect(getSimilarPayments(' Shop ', [-2000, -1000])).toBe('payee ~~ Shop and direction = out and amount >= 9.00 and amount <= 22.00');
    expect(getSimilarPayments(' ', [1000])).toBe('direction = in and amount >= 9.00 and amount <= 11.00');
  });

  it('counts only up to three figures in a relative date', () => {
    expect([parseQuery('date = last 999 days').ok, parseQuery('date = last 1000 days').ok]).toEqual([true, false]);
  });
});
