import { buildRuleOf, type MonthReview, type TargetChangeSummary, type TargetSuggestion } from '@budget/core';

export const FOOD: TargetSuggestion = {
  categoryId: 'food',
  name: 'Groceries',
  kind: 'low',
  rule: buildRuleOf({ amount: 25_000 }),
  suggested: 31_500,
  spent: [
    { month: '2026-09', amount: 29_800 },
    { month: '2026-10', amount: 34_250 },
    { month: '2026-11', amount: 31_120 },
  ],
};

export const FUN: TargetSuggestion = {
  ...FOOD,
  categoryId: 'fun',
  name: 'Fun',
  kind: 'high',
  rule: buildRuleOf({ kind: 'weekly', unit: 'week', dueDate: '2026-09-04', amount: 3000 }),
  suggested: 1500,
};

export const REVIEW: MonthReview = {
  month: '2026-11',
  isReviewed: false,
  income: 245_000,
  spent: 198_340,
  suggestions: [FOOD, FUN],
};

export const EFFECT: TargetChangeSummary = {
  months: [{ month: '2026-12', added: 6500, takenBack: 0 }],
  short: 0,
  fromLater: [],
};

export const SHORT: TargetChangeSummary = { ...EFFECT, short: 5000, fromLater: [{ month: '2027-01', amount: 5000 }] };
