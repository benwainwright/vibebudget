import { describe, expect, it } from 'vitest';
import {
  addMonths,
  currentMonth,
  formatMoney,
  formatMonth,
  isIsoDate,
  isMonth,
  monthOf,
  monthRange,
  parseMoney,
  sum,
  toDecimalString,
  toIsoDate,
} from '../src/index.ts';

describe('parseMoney', () => {
  it.each([
    ['12.34', 1234],
    ['-12.34', -1234],
    ['+5', 500],
    ['0.5', 50],
    ['1,250.00', 125000],
    ['  -0.01 ', -1],
    ['-0.00', 0],
    ['3.14159', 314],
  ])('parses %s', (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each(['', 'abc', '1.2.3', '--1'])('rejects %j', (input) => {
    expect(() => parseMoney(input)).toThrow(/Invalid amount/);
  });
});

describe('money formatting', () => {
  it('formats as currency', () => {
    expect(formatMoney(123456)).toBe('£1,234.56');
    expect(formatMoney(-50, 'EUR', 'en-GB')).toBe('-€0.50');
  });

  it('formats as a decimal string', () => {
    expect(toDecimalString(-1250)).toBe('-12.50');
  });

  it('sums amounts', () => {
    expect(sum([1, 2, -3, 10])).toBe(10);
    expect(sum([])).toBe(0);
  });
});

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
