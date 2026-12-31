import { expect, it } from 'bun:test';
import { MonthlySums } from '#src/forecast/monthly-sums.ts';

it('adds up each category by month, keeping money with no category apart', () => {
  const monthly = new MonthlySums<string | null>();
  monthly.add({ month: '2026-12', categoryId: 'food', amount: 100 });
  monthly.add({ month: '2026-12', categoryId: null, amount: 5 });
  monthly.add({ month: '2026-12', categoryId: 'food', amount: -30 });
  monthly.add({ month: '2027-01', categoryId: 'food', amount: 1 });
  expect(monthly.sums).toEqual([
    { month: '2026-12', date: '2026-12-01', categoryId: 'food', amount: 70 },
    { month: '2026-12', date: '2026-12-01', categoryId: null, amount: 5 },
    { month: '2027-01', date: '2027-01-01', categoryId: 'food', amount: 1 },
  ]);
});
