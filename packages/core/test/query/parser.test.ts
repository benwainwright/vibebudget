import { describe, expect, it } from 'vitest';
import { boundedQuery } from '#src/index.ts';
import { parseQuery, withOrder } from '#src/query/parse.ts';

const read = (text: string) => {
  const parsed = parseQuery(text);
  return parsed.ok ? parsed.query : parsed.error.message;
};

const text = (value: string) => ({ type: 'text', value });

describe('reading a query', () => {
  it('joins terms side by side, whatever kind they are', () => {
    expect(read('x "y z"')).toEqual({ type: 'and', left: text('x'), right: text('y z') });
    expect(read('x (y or z)')).toEqual({
      type: 'and',
      left: text('x'),
      right: { type: 'or', left: text('y'), right: text('z') },
    });
  });

  it('says what it didn’t expect, and what was missing at the end', () => {
    expect(read('colour = red')).toBe('Didn’t expect =');
    expect(read('x order by date "y"')).toBe('Didn’t expect "y"');
    expect(read('payee in')).toBe('Expected [ to start the list');
    expect(read('payee in [a')).toBe('Expected , or ] in the list');
    expect(read('x order by "date"')).toMatch(/^Expected .* to order by$/);
  });

  it('reads is empty and is not empty after a field that can be', () => {
    const empty = { type: 'empty', field: 'note' };
    expect(read('note is empty')).toEqual(empty);
    expect(read('Note IS NOT Empty')).toEqual({ type: 'not', node: empty });
    expect(read('not note is empty tesco')).toEqual({
      type: 'and',
      left: { type: 'not', node: empty },
      right: text('tesco'),
    });
    expect(read('amount is empty')).toBe('amount is never empty');
    expect(read('note is')).toBe('Expected empty or not empty after is');
    expect(read('note is late')).toBe('Expected empty or not empty after is');
    expect(read('note is not late')).toBe('Expected empty after is not');
  });

  it('still takes is and empty as words anywhere else', () => {
    expect(read('is empty')).toEqual({ type: 'and', left: text('is'), right: text('empty') });
    expect(read('payee = empty')).toMatchObject({ field: 'payee', value: 'empty' });
    expect(read('note "is" empty')).toMatchObject({
      left: { left: text('note'), right: text('is') },
      right: text('empty'),
    });
  });

  it('keeps a payee named like a date as it was written', () => {
    expect(read('payee = Today')).toMatchObject({ field: 'payee', value: 'Today' });
    expect(read('payee = Last week')).toMatchObject({
      type: 'and',
      left: { value: 'Last' },
      right: { value: 'week' },
    });
  });

  it('refuses a relative date with a unit it doesn’t know, or with its last word in quotes', () => {
    expect(parseQuery('date = 2 fish ago').ok).toBe(false);
    expect(parseQuery('date = 2 days "ago"').ok).toBe(false);
  });
});

describe('taking the order off a query', () => {
  it('needs both words, order and by, together', () => {
    expect(withOrder('stand by me', null)).toBe('stand by me');
    expect(withOrder('order pizza', null)).toBe('order pizza');
    expect(withOrder('pizza order by date', null)).toBe('pizza');
  });

  it('happens only when there are dates to add', () => {
    expect(boundedQuery({ query: 'pizza order by date', from: null, to: null })).toBe(
      'pizza order by date',
    );
    expect(boundedQuery({ query: 'pizza order by date', from: '2026-12-01', to: null })).toBe(
      'pizza and date >= 2026-12-01',
    );
  });
});
