import { describe, expect, it } from 'vitest';
import { firstDifference } from '#src/collections.ts';
import { definedOnly } from '#src/defined.ts';
import { required, valueFor, valueIfKnown } from '#src/lookup.ts';
import { omit } from '#src/omit.ts';

describe('definedOnly', () => {
  it('drops what has no value, and keeps nulls and other empty values', () => {
    const kept = definedOnly({ missing: undefined, none: null, empty: '', zero: 0, off: false });
    expect(Object.entries(kept)).toEqual([
      ['none', null],
      ['empty', ''],
      ['zero', 0],
      ['off', false],
    ]);
  });
});

describe('lookups', () => {
  it('reads the value of a key every record of its kind has', () => {
    expect(valueFor({ day: 1, week: 7 }, 'week')).toBe(7);
  });

  it('gives nothing for a key that isn’t there, or that only objects have', () => {
    const lengths: Record<string, number> = { week: 7 };
    expect(valueIfKnown(lengths, 'week')).toBe(7);
    expect(valueIfKnown(lengths, 'month')).toBeUndefined();
    expect(valueIfKnown(lengths, 'toString')).toBeUndefined();
  });

  it('stops at a value that should be there and isn’t', () => {
    expect(required(0)).toBe(0);
    expect(() => required(undefined)).toThrow('A value that should always be there is missing');
    expect(() => required(null)).toThrow('A value that should always be there is missing');
  });
});

describe('omit', () => {
  it('leaves out the keys it’s given and keeps the rest', () => {
    expect(omit({ id: 'a', name: 'Food', hidden: false }, ['id', 'hidden'])).toEqual({ name: 'Food' });
  });
});

describe('firstDifference', () => {
  it('is the first that isn’t nothing, or nothing when there is no difference', () => {
    expect(firstDifference(0, -2, 5)).toBe(-2);
    expect(firstDifference(0, 0)).toBe(0);
  });
});
