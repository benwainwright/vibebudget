import { describe, expect, it } from 'vitest';
import { completeQuery, highlightQuery } from '#src/query/complete.ts';

const roles = (text: string) =>
  highlightQuery(text).map((part) => `${text.slice(part.start, part.end)}:${part.role}`);

const at = (text: string) => completeQuery(text, text.length);

describe('what each part of a query is', () => {
  it('takes a word in quotes as text, even when it’s a field’s name', () => {
    expect(roles('tesco "payee" "memo"')).toEqual(['tesco:text', '"payee":text', '"memo":text']);
  });

  it('takes is, not and empty as one test, and whatever else follows is as an error', () => {
    expect(roles('note is empty and tag is not empty')).toEqual([
      'note:field',
      'is:operator',
      'empty:operator',
      'and:keyword',
      'tag:field',
      'is:operator',
      'not:operator',
      'empty:operator',
    ]);
    expect(roles('note is late')).toEqual(['note:field', 'is:operator', 'late:error']);
  });

  it('reads words after a date as text once the date is finished', () => {
    expect(roles('date = 2026-01-01 last week')).toEqual([
      'date:field',
      '=:operator',
      '2026-01-01:value',
      'last:text',
      'week:text',
    ]);
  });

  it('marks whatever follows the direction to order by as an error', () => {
    expect(roles('x order by date asc desc payee')).toEqual([
      'x:text',
      'order:keyword',
      'by:keyword',
      'date:field',
      'asc:keyword',
      'desc:error',
      'payee:error',
    ]);
  });

  it('goes back to reading commas as part of a word after a list', () => {
    expect(roles('payee in [a, b] c,d')).toEqual([
      'payee:field',
      'in:operator',
      '[:bracket',
      'a:value',
      ',:bracket',
      'b:value',
      ']:bracket',
      'c,d:text',
    ]);
  });
});

describe('what a query could go on to say', () => {
  it('expects a value after an operator with no field, and no date in it', () => {
    expect(at('= ')).toEqual({ expect: 'value', prefix: '', from: 2, to: 2, open: 0 });
    expect(at('= last ')).toEqual({ expect: 'next', prefix: '', from: 7, to: 7, open: 0 });
  });

  it('leaves a relative date unfinished only while nothing follows it', () => {
    expect(at('(date >= last) ')).toEqual({
      expect: 'next',
      prefix: '',
      from: 15,
      to: 15,
      open: 0,
    });
  });

  it('expects no list value until the list has been started', () => {
    expect(at('payee in x ')).toMatchObject({ expect: 'next' });
  });

  it('suggests from the cursor when it’s just before a word', () => {
    expect(completeQuery('payee = tesco', 8)).toMatchObject({
      expect: 'value',
      prefix: '',
      from: 8,
      to: 8,
    });
    expect(completeQuery('payee  = tesco', 6)).toMatchObject({
      expect: 'operator',
      prefix: '',
      from: 6,
      to: 6,
    });
  });

  it('goes by what’s before the cursor inside quotes', () => {
    expect(completeQuery('payee = "Bee B"', 12)).toMatchObject({ prefix: 'Bee', from: 8, to: 15 });
    expect(at(String.raw`payee = "a\ `.trim())).toMatchObject({ prefix: 'a\\' });
  });
});
