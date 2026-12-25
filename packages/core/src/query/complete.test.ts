import { describe, expect, it } from 'vitest';
import { completeQuery, highlightQuery } from './index.ts';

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
