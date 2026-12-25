import { describe, expect, it } from 'vitest';
import { ParseError, parsedOrError } from './parse-error.ts';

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
    expect(parsedOrError(parse)).toEqual({ ok: false, error: { message: 'Expected )', start: 3, end: 4 } });
  });

  it('lets any other error through', () => {
    expect(() => parsedOrError(failForAnotherReason)).toThrow('A bug');
  });
});
