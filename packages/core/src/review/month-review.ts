import { computeBudget } from '#src/budget/compute-budget.ts';
import type { Minor } from '#src/money.ts';
import { addMonths, getMonthOf, type IsoDate, type Month } from '#src/month.ts';
import { listTargetSuggestions, type ReviewInput, type TargetSuggestion } from './target-fit.ts';

export interface MonthReview {
  month: Month;
  isReviewed: boolean;
  income: Minor;
  spent: Minor;
  suggestions: TargetSuggestion[];
}

export const findMonthToReview = (today: IsoDate): Month => addMonths(getMonthOf(today), -1);

export function buildMonthReview({ reviewed, ...input }: ReviewInput & { reviewed: Month | null }): MonthReview {
  const month = findMonthToReview(input.today);
  const { income, activity, cashActivity = 0 } = computeBudget({ input: input.budget, month });
  return {
    month,
    isReviewed: reviewed === month,
    income,
    spent: 0 - activity - cashActivity,
    suggestions: listTargetSuggestions(input),
  };
}
