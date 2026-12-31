import { describe, expect, it } from 'bun:test';
import { computeTakenOutAhead } from '#src/autobudget/taken-out-ahead.ts';
import { income, simpleBudget } from '#test/support/fixtures.ts';

const takenOut = (spent: number) =>
  computeTakenOutAhead(
    simpleBudget({
      assignments: [
        { month: '2026-12', categoryId: 'fun', amount: 1000 },
        { month: '2027-01', categoryId: 'fun', amount: -3000 },
      ],
      transactions: [income(5000), { date: '2027-01-05', amount: -spent, categoryId: 'fun' }],
    }),
    '2026-12',
  );

describe('what later months have had taken out of them', () => {
  it('counts only what isn’t covered by money left over', () => {
    expect(takenOut(0)).toBe(2000);
  });

  it('never counts spending as taken out', () => {
    expect(takenOut(4000)).toBe(3000);
  });
});
