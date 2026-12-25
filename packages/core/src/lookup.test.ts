import { describe, expect, it } from 'vitest';
import { valueFor, valueIfKnown } from './lookup.ts';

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
});
