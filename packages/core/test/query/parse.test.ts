import { describe, expect, it } from 'vitest';
import { isQueryMatch, type Searchable } from '#src/query/match.ts';
import type { QueryNode } from '#src/query/nodes.ts';
import { parsedOrError, ParseError } from '#src/query/parse-error.ts';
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
const error = (text: string) => {
  const parsed = parseQuery(text);
  return parsed.ok ? null : parsed.error;
};

describe('parseQuery', () => {
  it('reads nothing as no query', () => {
    expect(parseQuery('  ')).toEqual({ ok: true, query: null });
    expect(isQueryMatch({ query: null, item: item(), names })).toBe(true);
  });

  it('binds and tighter than or, takes and as read, and groups with brackets', () => {
    expect(query('a or b c')).toEqual({
      type: 'or',
      left: { type: 'text', value: 'a' },
      right: {
        type: 'and',
        left: { type: 'text', value: 'b' },
        right: { type: 'text', value: 'c' },
      },
    });
    expect(query('not (a or "b c") and payee = x')).toEqual({
      type: 'and',
      left: {
        type: 'not',
        node: {
          type: 'or',
          left: { type: 'text', value: 'a' },
          right: { type: 'text', value: 'b c' },
        },
      },
      right: { type: 'compare', field: 'payee', operator: '=', value: 'x' },
    });

    expect(query('memo')).toEqual({ type: 'text', value: 'memo' });
    expect(query('AMOUNT >= £1,200.5')).toEqual({
      type: 'compare',
      field: 'amount',
      operator: '>=',
      value: 120_050,
    });
  });

  it('checks values against their field', () => {
    expect(query('amount = 12')).toMatchObject({ value: 1200 });
    expect(query('date < 2026-12-01')).toMatchObject({ value: '2026-12-01' });
    expect(query('day >= 28')).toMatchObject({ value: 28 });
    expect(query('direction = OUT')).toMatchObject({ value: 'out' });
    expect(error('amount > lots')).toEqual({
      message: 'Expected an amount for amount, like 12.50',
      start: 9,
      end: 13,
    });
    expect(error('date = 2026-02-30')?.message).toBe(
      'Expected a date for date, like 2026-12-31 or last month',
    );
    expect(error('date = soon')?.message).toBe(
      'Expected a date for date, like 2026-12-31 or last month',
    );
    expect(error('day = 32')?.message).toBe('Expected a day of the month, 1 to 31');
    expect(error('day = x')?.message).toBe('Expected a day of the month, 1 to 31');
    expect(error('direction = up')?.message).toBe('Expected in or out');
    expect(error('amount ~ 3')).toEqual({ message: 'amount can’t use ~', start: 7, end: 8 });
  });

  it('says where a query stops making sense', () => {
    expect(error('payee =')).toEqual({
      message: 'Expected a value for payee after =',
      start: 7,
      end: 7,
    });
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

const parse = () => {
  throw new ParseError({ message: 'Expected )', start: 3, end: 4 });
};

const failForAnotherReason = () => {
  throw new TypeError('A bug');
};

describe('parsedOrError', () => {
  it('gives back what was read', () => {
    expect(parsedOrError(() => ({ query: null }))).toEqual({ ok: true, query: null });
  });

  it('says where it couldn’t read any further', () => {
    expect(parsedOrError(parse)).toEqual({
      ok: false,
      error: { message: 'Expected )', start: 3, end: 4 },
    });
  });

  it('lets any other error through', () => {
    expect(() => parsedOrError(failForAnotherReason)).toThrow('A bug');
  });
});
