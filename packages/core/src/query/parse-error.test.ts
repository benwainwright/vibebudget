import { describe, expect, it } from 'vitest';
import { ParseError, parsedOrError } from './parse-error.ts';

describe('parsedOrError', () => {
  it('gives back what was read', () => {
    expect(parsedOrError(() => ({ query: null }))).toEqual({ ok: true, query: null });
  });

  it('says where it couldn’t read any further', () => {
    const parse = () => {
      throw new ParseError('Expected )', 3, 4);
    };
    expect(parsedOrError(parse)).toEqual({ ok: false, error: { message: 'Expected )', start: 3, end: 4 } });
  });

  it('lets any other error through', () => {
    const parse = () => {
      throw new TypeError('A bug');
    };
    expect(() => parsedOrError(parse)).toThrow('A bug');
  });
});
