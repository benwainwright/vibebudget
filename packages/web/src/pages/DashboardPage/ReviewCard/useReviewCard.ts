import { formatMonth } from '@budget/core';
import { formatCount } from '#src/lib/counted.ts';
import { useReview } from '#src/queries/use-queries.ts';

export function useReviewCard() {
  const { data } = useReview();
  if (!data || data.isReviewed || data.suggestions.length === 0) {
    return null;
  }
  const count = data.suggestions.length;
  return { monthName: formatMonth(data.month), what: `${formatCount(count, 'target')} ${count === 1 ? 'doesn’t' : 'don’t'}` };
}
