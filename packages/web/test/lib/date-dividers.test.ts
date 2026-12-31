import { describe, expect, it } from 'bun:test';
import { dividerBetween } from '#src/lib/date-dividers.ts';

describe('dividerBetween', () => {
  it('leaves the first payment and payments on the same day undivided', () => {
    expect(dividerBetween(undefined, '2026-12-24')).toBeUndefined();
    expect(dividerBetween('2026-12-24', '2026-12-24')).toBeUndefined();
  });

  it('divides days, and weeks from Monday', () => {
    expect(dividerBetween('2026-12-21', '2026-12-27')).toBe('day');
    expect(dividerBetween('2026-12-27', '2026-12-28')).toBe('week');
    expect(dividerBetween('2026-12-22', '2026-12-30')).toBe('week');
  });

  it('keeps a week that runs over the new year whole', () => {
    expect(dividerBetween('2026-12-31', '2027-01-03')).toBe('day');
    expect(dividerBetween('2023-12-31', '2024-01-01')).toBe('week');
  });
});
