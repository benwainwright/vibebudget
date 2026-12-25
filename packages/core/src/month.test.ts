import { describe, expect, it } from 'vitest';
import { addMonths, currentMonth, formatMonth, isIsoDate, isMonth, monthOf, monthRange, toIsoDate } from './index.ts';

describe('months', () => {
  it('validates months and dates', () => {
    expect(isMonth('2026-12')).toBe(true);
    expect(isMonth('2026-13')).toBe(false);
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-32')).toBe(false);
    // Days that month doesn't have.
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-04-31')).toBe(false);
  });

  it('derives months from dates', () => {
    expect(monthOf('2026-12-14')).toBe('2026-12');
    expect(currentMonth(new Date('2026-03-05T10:00:00Z'))).toBe('2026-03');
    expect(toIsoDate(new Date('2026-03-05T10:00:00Z'))).toBe('2026-03-05');
    expect(currentMonth()).toMatch(/^\d{4}-\d{2}$/);
  });

  it('adds months across year boundaries', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-06', -18)).toBe('2024-12');
    expect(() => addMonths('nope', 1)).toThrow(/Invalid month/);
  });

  it('builds inclusive month ranges', () => {
    expect(monthRange('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthRange('2026-03', '2026-02')).toEqual([]);
  });

  it('formats months for display', () => {
    expect(formatMonth('2026-12')).toBe('December 2026');
  });
});
