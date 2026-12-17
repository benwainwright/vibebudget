import { describe, expect, it } from 'vitest';
import {
  completeQuery,
  highlightQuery,
  matchesQuery,
  operatorsFor,
  parseQuery,
  quoteValue,
  tokenize,
  type QueryNode,
  type Searchable,
} from '../src/query.ts';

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
const error = (text: string) => {
  const parsed = parseQuery(text);
  return parsed.ok ? null : parsed.error;
};

describe('tokenize', () => {
  it('reads words, strings, operators and brackets, and marks what it can’t read', () => {
    expect(tokenize('(payee!="a \\"b\\"" ! x').map((token) => [token.kind, token.value])).toEqual([
      ['open', '('],
      ['word', 'payee'],
      ['operator', '!='],
      ['string', 'a "b"'],
      ['unknown', '!'],
      ['word', 'x'],
    ]);
    expect(tokenize('"open')[0]).toMatchObject({ kind: 'string', value: 'open', unterminated: true });
    expect(tokenize(' ) ')[0]).toMatchObject({ kind: 'close', start: 1, end: 2 });
  });
});

describe('parseQuery', () => {
  it('reads nothing as no query', () => {
    expect(parseQuery('  ')).toEqual({ ok: true, query: null });
    expect(matchesQuery(null, item(), names)).toBe(true);
  });

  it('binds and tighter than or, takes and as read, and groups with brackets', () => {
    expect(query('a or b c')).toEqual({
      type: 'or',
      left: { type: 'text', value: 'a' },
      right: { type: 'and', left: { type: 'text', value: 'b' }, right: { type: 'text', value: 'c' } },
    });
    expect(query('not (a or "b c") and payee = x')).toEqual({
      type: 'and',
      left: { type: 'not', node: { type: 'or', left: { type: 'text', value: 'a' }, right: { type: 'text', value: 'b c' } } },
      right: { type: 'compare', field: 'payee', operator: '=', value: 'x' },
    });
    // A field name on its own is just text.
    expect(query('memo')).toEqual({ type: 'text', value: 'memo' });
    expect(query('AMOUNT >= £1,200.5')).toEqual({ type: 'compare', field: 'amount', operator: '>=', value: 120050 });
  });

  it('checks values against their field', () => {
    expect(query('amount = 12')).toMatchObject({ value: 1200 });
    expect(query('date < 2026-12-01')).toMatchObject({ value: '2026-12-01' });
    expect(query('day >= 28')).toMatchObject({ value: 28 });
    expect(query('direction = OUT')).toMatchObject({ value: 'out' });
    expect(error('amount > lots')).toEqual({ message: 'Expected an amount for amount, like 12.50', start: 9, end: 13 });
    expect(error('date = 2026-02-30')?.message).toBe('Expected a date for date, like 2026-12-31');
    expect(error('date = soon')?.message).toBe('Expected a date for date, like 2026-12-31');
    expect(error('day = 32')?.message).toBe('Expected a day of the month, 1 to 31');
    expect(error('day = x')?.message).toBe('Expected a day of the month, 1 to 31');
    expect(error('direction = up')?.message).toBe('Expected in or out');
    expect(error('amount ~ 3')).toEqual({ message: 'amount can’t use ~', start: 7, end: 8 });
  });

  it('says where a query stops making sense', () => {
    expect(error('payee =')).toEqual({ message: 'Expected a value for payee after =', start: 7, end: 7 });
    expect(error('payee = )')?.message).toBe('Expected a value for payee after =');
    expect(error('payee = "x')?.message).toBe('Expected a closing "');
    expect(error('"x')?.message).toBe('Expected a closing "');
    expect(error('(a')).toEqual({ message: 'Expected )', start: 2, end: 2 });
    expect(error('a)')?.message).toBe('Didn’t expect ) without its (');
    expect(error('a or')?.message).toBe('Expected something to search for');
    expect(error('and')?.message).toBe('Didn’t expect and');
    expect(error('= x')?.message).toBe('Expected a field before =');
    expect(error('!')?.message).toBe('Didn’t expect !');
    expect(error('a !')?.message).toBe('Didn’t expect !');
  });
});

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

describe('highlightQuery', () => {
  it('colours each part by what it is, and marks the error', () => {
    const text = '(payee ~ "x") and not memo tesco amount > lots !';
    expect(highlightQuery(text).map((part) => [text.slice(part.start, part.end), part.role])).toEqual([
      ['(', 'bracket'],
      ['payee', 'field'],
      ['~', 'operator'],
      ['"x"', 'value'],
      [')', 'bracket'],
      ['and', 'keyword'],
      ['not', 'keyword'],
      ['memo', 'text'],
      ['tesco', 'text'],
      ['amount', 'field'],
      ['>', 'operator'],
      ['lots', 'error'],
      ['!', 'error'],
    ]);
    expect(highlightQuery('"open').map((part) => part.role)).toEqual(['error']);
  });
});

describe('completeQuery', () => {
  const at = (text: string, cursor = text.length) => completeQuery(text, cursor);

  it('expects a term to start with, an operator after a field and a value after that', () => {
    expect(at('')).toEqual({ expect: 'term', field: undefined, prefix: '', from: 0, to: 0, open: 0 });
    expect(at('pa')).toEqual({ expect: 'term', field: undefined, prefix: 'pa', from: 0, to: 2, open: 0 });
    expect(at('payee ')).toMatchObject({ expect: 'operator', field: 'payee' });
    expect(at('payee =')).toMatchObject({ expect: 'value', field: 'payee', from: 7 });
    expect(at('payee = "Bee B')).toMatchObject({ expect: 'value', field: 'payee', prefix: 'Bee B', from: 8, to: 14 });
    // In the middle of a word, the whole word is replaced.
    expect(at('payee = tesco', 10)).toMatchObject({ expect: 'value', prefix: 'te', from: 8, to: 13 });
  });

  it('expects and, or or a bracket after a clause, keeping count of brackets', () => {
    expect(at('payee = x ')).toMatchObject({ expect: 'next', field: undefined });
    expect(at('((a) ')).toMatchObject({ expect: 'next', open: 1 });
    expect(at('a) ')).toMatchObject({ expect: 'next', open: 0 });
    expect(at('a and ')).toMatchObject({ expect: 'term' });
    expect(at('not ')).toMatchObject({ expect: 'term' });
    expect(at('"a" ')).toMatchObject({ expect: 'next' });
    expect(at('a ! ')).toMatchObject({ expect: 'next' });
    expect(at('amount > 5 an')).toMatchObject({ expect: 'next', prefix: 'an', from: 11 });
    // A word where an operator goes: the field was just text.
    expect(at('payee te')).toMatchObject({ expect: 'next', field: undefined, prefix: 'te' });
  });
});

describe('helpers', () => {
  it('lists the operators a field can use', () => {
    expect(operatorsFor('payee')).toContain('~~');
    expect(operatorsFor('amount')).toContain('>=');
    expect(operatorsFor('direction')).toEqual(['=', '!=']);
  });

  it('quotes a value only when it needs it', () => {
    expect(quoteValue('Tesco')).toBe('Tesco');
    expect(quoteValue('Bee Barbers')).toBe('"Bee Barbers"');
    expect(quoteValue('and')).toBe('"and"');
    expect(quoteValue('')).toBe('""');
    expect(quoteValue('say "hi"')).toBe('"say \\"hi\\""');
  });
});
