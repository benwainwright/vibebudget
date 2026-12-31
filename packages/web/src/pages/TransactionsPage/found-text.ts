import { hasText } from '@budget/core';
import { formatCount } from '#src/lib/counted.ts';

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
  const found = formatCount(count, 'transaction');
  return hasMore ? `Showing the first ${found}` : `Showing ${found}`;
}
