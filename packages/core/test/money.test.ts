import { describe, expect, it } from 'bun:test';
import { formatMoney, parseMoney, sum, toDecimalString } from '#src/index.ts';

describe('parseMoney', () => {
  it.each([
    ['12.34', 1234],
    ['-12.34', -1234],
    ['+5', 500],
    ['0.5', 50],
    ['1,250.00', 125_000],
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
    expect(formatMoney({ amount: 123_456 })).toBe('£1,234.56');
    expect(formatMoney({ amount: -50, currency: 'EUR', locale: 'en-GB' })).toBe('-€0.50');
  });

  it('formats as a decimal string', () => {
    expect(toDecimalString(-1250)).toBe('-12.50');
  });

  it('sums amounts', () => {
    expect(sum([1, 2, -3, 10])).toBe(10);
    expect(sum([])).toBe(0);
  });
});
