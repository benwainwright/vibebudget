import { describe, expect, it } from 'bun:test';
import { computeMonthlyAverage } from '#src/lib/monthly-average.ts';

const months = ['2026-10', '2026-11', '2026-12', '2027-01'];

describe('a monthly average', () => {
  it('counts only the months that have finished', () => {
    expect(computeMonthlyAverage({ amounts: [1000, 2000, 100, 0], months, current: '2026-12' })).toBe(1500);
  });

  it('counts this month, but not later ones, when none has finished', () => {
    expect(computeMonthlyAverage({ amounts: [300, 0, 0, 0], months, current: '2026-10' })).toBe(300);
  });

  it('counts every month when they’re all to come', () => {
    expect(computeMonthlyAverage({ amounts: [100, 200, 300, 401], months, current: '2026-09' })).toBe(250);
  });
});
