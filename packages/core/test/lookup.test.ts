import { describe, expect, it } from 'bun:test';
import { isAnyOf, isKeyOf, listKeys, getMessage, requireNarrowed, readProperty, recordOf, requirePresent } from '#src/index.ts';

const PRICES = { tea: 1, cake: 0 };

const isTea = (value: string): value is 'tea' => value === 'tea';

describe('required', () => {
  it('gives the value, and refuses one that’s missing', () => {
    expect(requirePresent(0)).toBe(0);
    expect(() => requirePresent(null)).toThrow('missing');
  });
});

describe('narrowed', () => {
  it('gives the value when its check passes, and refuses it when it doesn’t', () => {
    expect(requireNarrowed('tea', isTea)).toBe('tea');
    expect(() => requireNarrowed('cake', isTea)).toThrow('not of the type');
  });
});

describe('isAnyOf', () => {
  it('knows the items of a list', () => {
    expect(isAnyOf(['day', 'week'], 'week')).toBe(true);
    expect(isAnyOf(['day', 'week'], undefined)).toBe(false);
  });
});

describe('an object’s own keys', () => {
  it('are told from others, and listed', () => {
    expect(isKeyOf(PRICES, 'cake')).toBe(true);
    expect(isKeyOf(PRICES, 'toString')).toBe(false);
    expect(isKeyOf(PRICES, 1)).toBe(false);
    expect(listKeys(PRICES)).toEqual(['tea', 'cake']);
  });

  it('can each be given a value', () => {
    expect(recordOf(['tea', 'cake'], (name) => name.length)).toEqual({ tea: 3, cake: 4 });
  });
});

describe('propertyOf', () => {
  it('reads a property of anything', () => {
    expect(readProperty(PRICES, 'tea')).toBe(1);
    expect(readProperty(null, 'tea')).toBeUndefined();
    expect(readProperty('text', 'tea')).toBeUndefined();
  });
});

describe('messageOf', () => {
  it('says what went wrong, whatever was thrown', () => {
    expect(getMessage(new Error('No money'))).toBe('No money');
    expect(getMessage('No money')).toBe('No money');
  });
});
