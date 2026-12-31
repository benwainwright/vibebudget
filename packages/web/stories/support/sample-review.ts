import { addMonths, buildRuleOf, type MonthReview, type TargetChangeSummary, type TargetSuggestion } from '@budget/core';
import { THIS_MONTH } from './sample-money.ts';

const LAST_MONTH = addMonths(THIS_MONTH, -1);
const MONTH_BEFORE = addMonths(LAST_MONTH, -1);
const TWO_BEFORE = addMonths(MONTH_BEFORE, -1);
const NEXT_MONTH = addMonths(THIS_MONTH, 1);

const FOOD: TargetSuggestion = {
  categoryId: 'food',
  name: 'Groceries',
  kind: 'low',
  rule: buildRuleOf({ amount: 25_000 }),
  suggested: 31_500,
  spent: [
    { month: TWO_BEFORE, amount: 29_800 },
    { month: MONTH_BEFORE, amount: 34_250 },
    { month: LAST_MONTH, amount: 31_120 },
  ],
};

const FUN: TargetSuggestion = {
  categoryId: 'fun',
  name: 'Fun',
  kind: 'high',
  rule: buildRuleOf({ amount: 12_000 }),
  suggested: 7000,
  spent: [
    { month: TWO_BEFORE, amount: 4100 },
    { month: MONTH_BEFORE, amount: 6890 },
    { month: LAST_MONTH, amount: 5520 },
  ],
};

export const REVIEW: MonthReview = {
  month: LAST_MONTH,
  isReviewed: false,
  income: 245_000,
  spent: 198_340,
  suggestions: [FOOD, FUN],
};

export const REVIEW_EFFECT: TargetChangeSummary = {
  months: [
    { month: THIS_MONTH, added: 6500, takenBack: 5000 },
    { month: NEXT_MONTH, added: 1500, takenBack: 0 },
  ],
  short: 5000,
  fromLater: [{ month: NEXT_MONTH, amount: 5000 }],
};
