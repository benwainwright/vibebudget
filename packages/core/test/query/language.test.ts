import { describe, expect, it } from 'bun:test';
import { tokenize } from '#src/query/language.ts';

describe('tokenize', () => {
  it('reads words, strings, operators and brackets, and marks what it can’t read', () => {
    expect(tokenize(String.raw`(payee!="a \"b\"" ! x`).map((token) => [token.kind, token.value])).toEqual([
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
