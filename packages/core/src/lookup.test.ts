import { describe, expect, it } from 'vitest';
import { required, valueFor, valueIfKnown } from './lookup.ts';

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
