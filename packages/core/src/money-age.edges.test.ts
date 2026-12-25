import { describe, expect, it } from 'vitest';
import { MoneyAges } from './index.ts';
import { today } from './testing/fixtures.ts';

describe('how old money is', () => {
  it('takes months in order, and the oldest by date first, however they were recorded', () => {
    const ages = new MoneyAges(
      [
        { month: '2026-12', categoryId: 'a', amount: -50 },
        { month: '2026-11', categoryId: 'a', amount: 100 },
      ],
      [],
      today,
    );
    // December took 50 of November's back.
    expect(ages.spend('a', '2026-12-01', 100, 100).amount).toBe(50);

    const later = new MoneyAges([], [], today);
    later.budget('a', { month: '2026-12', date: '2026-12-10', amount: 100 });
    later.budget('a', { month: '2026-11', date: '2026-11-30', amount: 100 });
    expect(later.spend('a', '2026-12-20', 100, 200)).toEqual({ amount: 100, pennyDays: 2000 });
    // What's spent has gone for good.
    expect(later.spend('a', '2026-12-20', 500, 100)).toEqual({ amount: 100, pennyDays: 1000 });
  });

  it('takes money back only from its own month and earlier ones', () => {
    const ages = new MoneyAges([], [], today);
    ages.budget('a', { month: '2026-12', date: '2026-12-01', amount: 100 });
    ages.budget('a', { month: '2027-01', date: '2026-12-02', amount: 100 });
    ages.budget('a', { month: '2026-12', date: '2026-12-03', amount: -60 });
    expect(ages.spend('a', '2026-12-31', 500, 100).amount).toBe(40);
    expect(ages.spend('a', '2027-01-01', 500, 100).amount).toBe(100);
  });

  it('dates only what wasn’t recorded from the 1st', () => {
    const ages = new MoneyAges(
      [{ month: '2026-12', categoryId: 'a', amount: 300 }],
      [{ month: '2026-12', categoryId: 'a', date: '2026-12-11', amount: 100 }],
      today,
    );
    expect(ages.spend('a', '2026-12-21', 300, 300)).toEqual({ amount: 300, pennyDays: 200 * 20 + 100 * 10 });
  });
});
