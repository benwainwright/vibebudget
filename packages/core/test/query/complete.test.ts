import { describe, expect, it } from 'vitest';
import { completeQuery, highlightQuery } from '#src/query/complete.ts';

describe('highlightQuery', () => {
  it('colours each part by what it is, and marks the error', () => {
    const text = '(payee ~ "x") and not memo tesco amount > lots !';
    expect(
      highlightQuery(text).map((part) => [text.slice(part.start, part.end), part.role]),
    ).toEqual([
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

const at = (text: string, cursor = text.length) => completeQuery(text, cursor);

describe('completeQuery', () => {
  it('expects a term to start with, an operator after a field and a value after that', () => {
    expect(at('')).toEqual({ expect: 'term', prefix: '', from: 0, to: 0, open: 0 });
    expect(at('pa')).toEqual({ expect: 'term', prefix: 'pa', from: 0, to: 2, open: 0 });
    expect(at('payee ')).toMatchObject({ expect: 'operator', field: 'payee' });
    expect(at('payee =')).toMatchObject({ expect: 'value', field: 'payee', from: 7 });
    expect(at('payee = "Bee B')).toMatchObject({
      expect: 'value',
      field: 'payee',
      prefix: 'Bee B',
      from: 8,
      to: 14,
    });

    expect(at('payee = tesco', 10)).toMatchObject({
      expect: 'value',
      prefix: 'te',
      from: 8,
      to: 13,
    });
  });

  it('expects and, or or a bracket after a clause, keeping count of brackets', () => {
    expect(at('payee = x ')).toEqual({ expect: 'next', prefix: '', from: 10, to: 10, open: 0 });
    expect(at('((a) ')).toMatchObject({ expect: 'next', open: 1 });
    expect(at('a) ')).toMatchObject({ expect: 'next', open: 0 });
    expect(at('a and ')).toMatchObject({ expect: 'term' });
    expect(at('not ')).toMatchObject({ expect: 'term' });
    expect(at('"a" ')).toMatchObject({ expect: 'next' });
    expect(at('a ! ')).toMatchObject({ expect: 'next' });
    expect(at('amount > 5 an')).toMatchObject({ expect: 'next', prefix: 'an', from: 11 });

    expect(at('payee te')).toEqual({ expect: 'next', prefix: 'te', from: 6, to: 8, open: 0 });
  });

  it('expects empty after is, and an operator while one spelt as a word is being typed', () => {
    expect(at('note i')).toEqual({
      expect: 'operator',
      field: 'note',
      prefix: 'i',
      from: 5,
      to: 6,
      open: 0,
    });
    expect(at('note "i')).toMatchObject({ expect: 'next' });
    expect(at('note is ')).toMatchObject({ expect: 'is', field: 'note' });
    expect(at('note is not ')).toMatchObject({ expect: 'is-not' });
    expect(at('note is not empty ')).toMatchObject({ expect: 'next' });
  });
});
