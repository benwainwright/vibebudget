import { describe, expect, it } from 'bun:test';
import {
  addMonths,
  currentMonth,
  formatMonth,
  isIsoDate,
  isMonth,
  monthNumberOf,
  monthOf,
  monthRange,
  monthsBetween,
  toIsoDate,
  yearOf,
} from '#src/index.ts';

describe('months', () => {
  it('validates months and dates', () => {
    expect(isMonth('2026-12')).toBe(true);
    expect(isMonth('2026-13')).toBe(false);
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-32')).toBe(false);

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

  it('counts the months from one to another, either way round', () => {
    expect(monthsBetween('2026-11', '2027-02')).toBe(3);
    expect(monthsBetween('2027-02', '2026-11')).toBe(-3);
    expect(monthsBetween('2026-12', '2026-12')).toBe(0);
  });

  it('reads the year and month out of a date', () => {
    expect(yearOf('2026-07-14')).toBe('2026');
    expect(monthNumberOf('2026-07-14')).toBe(7);
  });

  it('formats months for display', () => {
    expect(formatMonth('2026-12')).toBe('December 2026');
  });
});
