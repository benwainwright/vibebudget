import { describe, expect, it } from 'bun:test';
import { computeFirstDifference } from '#src/collections.ts';
import { pickDefined } from '#src/defined.ts';
import { isAnyOf, isKeyOf, listKeys, requireNarrowed, requirePresent, getValue, findValueIfKnown } from '#src/lookup.ts';

describe('definedOnly', () => {
  it('drops what has no value, and keeps nulls and other empty values', () => {
    const kept = pickDefined({ missing: undefined, none: null, empty: '', zero: 0, off: false });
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
    expect(getValue({ day: 1, week: 7 }, 'week')).toBe(7);
  });

  it('gives nothing for a key that isn’t there, or that only objects have', () => {
    const lengths: Record<string, number> = { week: 7 };
    expect(findValueIfKnown(lengths, 'week')).toBe(7);
    expect(findValueIfKnown(lengths, 'month')).toBeUndefined();
    expect(findValueIfKnown(lengths, 'toString')).toBeUndefined();
  });

  it('stops at a value that should be there and isn’t', () => {
    expect(requirePresent(0)).toBe(0);
    expect(() => requirePresent(undefined)).toThrow('A value that should always be there is missing');
    expect(() => requirePresent(null)).toThrow('A value that should always be there is missing');
  });
});

const isText = (value: unknown): value is string => typeof value === 'string';

describe('type guards', () => {
  const lengths = { day: 1, week: 7 };

  it('knows which values are in a list', () => {
    expect(isAnyOf(['day', 'week'], 'week')).toBe(true);
    expect(isAnyOf(['day', 'week'], 'month')).toBe(false);
    expect(isAnyOf(['day', 'week'], undefined)).toBe(false);
  });

  it('knows an object’s own keys, and not those that every object has', () => {
    expect(isKeyOf(lengths, 'week')).toBe(true);
    expect(isKeyOf(lengths, 'toString')).toBe(false);
    expect(listKeys(lengths)).toEqual(['day', 'week']);
  });

  it('stops at a value that isn’t of the type it should be', () => {
    expect(requireNarrowed('week', isText)).toBe('week');
    expect(() => requireNarrowed(7, isText)).toThrow('A value is not of the type it should always be');
  });
});

describe('firstDifference', () => {
  it('is the first that isn’t nothing, or nothing when there is no difference', () => {
    expect(computeFirstDifference(0, -2, 5)).toBe(-2);
    expect(computeFirstDifference(0, 0)).toBe(0);
  });
});
