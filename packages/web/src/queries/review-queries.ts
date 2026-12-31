import type { Month, TargetChange } from '@budget/core';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';

export const reviewQueries = {
  review: () => queryOptions({ queryKey: ['review'], queryFn: () => unwrap(client.review.$get()), staleTime: 0 }),
  reviewPreview: (month: Month, changes: TargetChange[]) =>
    queryOptions({
      queryKey: ['review-preview', month, changes],
      queryFn: () => unwrap(client.review.preview.$post({ json: { month, changes } })),
      staleTime: 0,
      gcTime: 0,
      placeholderData: keepPreviousData,
    }),
};
