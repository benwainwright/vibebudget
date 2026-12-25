import { describe, expect, it } from 'vitest';
import { amountType, formatDate, money } from '../src/lib/format.ts';
import { parseMoneyInput } from '../src/lib/money-input.ts';

describe('format', () => {
  it('formats money and dates', () => {
    expect(money(-123_456)).toBe('-£1,234.56');
    expect(money(100, 'EUR')).toBe('€1.00');
    expect(formatDate('2026-12-01')).toBe('1 Dec 2026');
  });

  it('parses money typed by a person', () => {
    expect(parseMoneyInput('£1,200.50')).toBe(120_050);
    expect(parseMoneyInput(' ')).toBe(0);
    expect(parseMoneyInput('ten')).toBeNull();
  });

  it('colours amounts', () => {
    expect(amountType(-1)).toBe('danger');
    expect(amountType(1)).toBe('success');
    expect(amountType(0)).toBe('secondary');
  });
});
