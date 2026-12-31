import { addMonths, formatMonth, getCurrentMonth } from '@budget/core';
import { useReview } from '#src/queries/use-queries.ts';

export function useReviewPage() {
  const { data, error, isPending } = useReview();
  const monthName = formatMonth(data?.month ?? addMonths(getCurrentMonth(), -1));
  const isToDo = data !== undefined && !data.isReviewed && data.suggestions.length > 0;
  return { monthName, review: data, toDo: isToDo ? data : null, error, isPending };
}
