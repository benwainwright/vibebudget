import { describe, expect, it } from 'bun:test';
import { buildMonthReview, reviewChangesSchema } from '#src/index.ts';
import { income, simpleBudget } from '#test/support/fixtures.ts';

const budget = simpleBudget({
  assignments: [{ month: '2026-09', categoryId: 'bills', amount: 1 }],
  targets: [{ categoryId: 'fun', month: '2026-09', amount: 10_000 }],
  transactions: [
    income(90_000, '2026-12-01'),
    income(80_000, '2027-01-01'),
    ...['2026-10', '2026-11', '2026-12'].map((month) => ({ date: `${month}-05`, amount: -15_000, categoryId: 'fun' })),
  ],
  cash: [{ date: '2026-12-06', amount: -500, categoryId: 'bills' }],
});

const review = (reviewed: string | null) => buildMonthReview({ budget, schedules: [], today: '2027-01-02', reviewed });

describe('buildMonthReview', () => {
  it('says what came in and went out last month, cash included, and which targets don’t fit', () => {
    expect(review(null)).toMatchObject({
      month: '2026-12',
      isReviewed: false,
      income: 90_000,
      spent: 15_500,
      suggestions: [{ categoryId: 'fun', kind: 'low', suggested: 15_000 }],
    });
  });

  it('is done once that month has been reviewed, and not by an earlier one', () => {
    expect(review('2026-12').isReviewed).toBe(true);
    expect(review('2026-11').isReviewed).toBe(false);
  });
});

describe('reviewChangesSchema', () => {
  const fun = { categoryId: 'fun', amount: 100 };

  it('takes no changes, and leaves later months alone unless told', () => {
    expect(reviewChangesSchema.parse({ month: '2026-12', changes: [] })).toEqual({
      month: '2026-12',
      changes: [],
      canTakeFromLater: false,
    });
  });

  it('refuses a category twice, and an amount below nothing', () => {
    expect(reviewChangesSchema.safeParse({ month: '2026-12', changes: [fun, fun] }).success).toBe(false);
    expect(reviewChangesSchema.safeParse({ month: '2026-12', changes: [{ ...fun, amount: -1 }] }).success).toBe(false);
    expect(reviewChangesSchema.safeParse({ month: '2026-12', changes: [fun, { ...fun, categoryId: 'bills' }] }).success).toBe(true);
  });
});
