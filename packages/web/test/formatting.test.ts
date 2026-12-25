import { ruleSchema } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { CUSTOM, presetPicker } from '#src/lib/custom-choice.ts';
import { firstProblem } from '#src/lib/first-problem.ts';
import { forecastRange, lastForecastDay } from '#src/lib/forecast-range.ts';
import { amountType, formatDate, money } from '#src/lib/format.ts';
import { categoryName } from '#src/lib/labels.ts';
import { parseMoneyInput } from '#src/lib/money-input.ts';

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

describe('labels and forms', () => {
  it('names categories, including the reserved ones', () => {
    const categories = [{ id: 'rent', groupId: 'g', name: 'Rent', sortOrder: 1, hidden: false, potId: null }];
    expect(categoryName({ categoryId: null, categories })).toBe('No category');
    expect(categoryName({ categoryId: 'income', categories })).toBe('Ready to Assign');
    expect(categoryName({ categoryId: 'transfer:cash', categories, accounts: [{ id: 'cash', name: 'Cash' } as never] })).toBe(
      'Transfer: Cash',
    );
    expect(categoryName({ categoryId: 'transfer:gone', categories })).toBe('Transfer: another account');
    expect(categoryName({ categoryId: 'transfer', categories })).toBe('Transfer between accounts');
    expect(categoryName({ categoryId: 'rent', categories })).toBe('Rent');
    expect(categoryName({ categoryId: 'gone', categories })).toBe('Unknown category');
  });

  it('reports the first schema problem', () => {
    expect(firstProblem(ruleSchema.safeParse({ name: 'x', query: '', categoryId: 'c' }))).toBe('Enter a query to match transactions with');
    expect(firstProblem(ruleSchema.safeParse({ name: 'x', query: 'account = a', categoryId: 'c' }))).toBeNull();
  });
});

describe('picking from presets and “your own dates”', () => {
  it('passes a preset on, but not the entry that stands for your own dates', () => {
    const pick = vi.fn();
    const choose = presetPicker<'week'>(pick);
    choose(CUSTOM);
    expect(pick).not.toHaveBeenCalled();
    choose('week');
    expect(pick).toHaveBeenCalledExactlyOnceWith('week');
  });
});

const now = new Date('2026-12-24T12:00:00Z');
const range = (query: string) => forecastRange(new URLSearchParams(query), now);

describe('the days a forecast covers', () => {
  it('is the next 12 months, or as many as the address says', () => {
    const year = { from: '2026-12-24', to: '2027-12-31', preset: '12' };
    expect(range('')).toEqual(year);
    expect(range('months=7')).toEqual(year);
    expect(range('months=3')).toEqual({ from: '2026-12-24', to: '2027-03-31', preset: '3' });
  });

  it('is any two days still to come', () => {
    expect(range('start=2027-02-03&end=2027-04-05&months=3')).toEqual({ from: '2027-02-03', to: '2027-04-05', preset: null });
    expect(range('start=2026-12-01&end=2027-04-05')).toEqual({ from: '2026-12-24', to: '2027-04-05', preset: null });
    expect(lastForecastDay(now)).toBe('2031-12-31');
    for (const query of ['start=2027-02-03', 'start=x&end=2027-02-03', 'start=2027-02-03&end=x', 'start=2027-03-01&end=2027-02-01']) {
      expect(range(query).preset).toBe('12');
    }
    expect(range('start=2026-11-01&end=2026-12-01').preset).toBe('12');
    expect(range('start=2027-01-01&end=2032-01-01').preset).toBe('12');
  });
});
