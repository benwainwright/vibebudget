import { describe, expect, it } from 'vitest';
import {
  isAnyOf,
  isKeyOf,
  keysOf,
  messageOf,
  narrowed,
  propertyOf,
  recordOf,
  required,
} from '#src/index.ts';

const PRICES = { tea: 1, cake: 0 };

const isTea = (value: string): value is 'tea' => value === 'tea';

describe('required', () => {
  it('gives the value, and refuses one that’s missing', () => {
    expect(required(0)).toBe(0);
    expect(() => required(null)).toThrow('missing');
  });
});

describe('narrowed', () => {
  it('gives the value when its check passes, and refuses it when it doesn’t', () => {
    expect(narrowed('tea', isTea)).toBe('tea');
    expect(() => narrowed('cake', isTea)).toThrow('not of the type');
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
    expect(keysOf(PRICES)).toEqual(['tea', 'cake']);
  });

  it('can each be given a value', () => {
    expect(recordOf(['tea', 'cake'], (name) => name.length)).toEqual({ tea: 3, cake: 4 });
  });
});

describe('propertyOf', () => {
  it('reads a property of anything', () => {
    expect(propertyOf(PRICES, 'tea')).toBe(1);
    expect(propertyOf(null, 'tea')).toBeUndefined();
    expect(propertyOf('text', 'tea')).toBeUndefined();
  });
});

describe('messageOf', () => {
  it('says what went wrong, whatever was thrown', () => {
    expect(messageOf(new Error('No money'))).toBe('No money');
    expect(messageOf('No money')).toBe('No money');
  });
});
