import { hasText } from '@budget/core';

interface Found {
  readonly isLoading: boolean;
  readonly count: number;
  readonly hasMore: boolean;
  readonly queryText: string;
}

export function describeFoundText({ isLoading, count, hasMore, queryText }: Found) {
  if (isLoading || count === 0 || !hasText(queryText)) {
    return '';
  }
  return hasMore ? `Showing the first ${String(count)} transactions` : `Showing ${String(count)} transactions`;
}
