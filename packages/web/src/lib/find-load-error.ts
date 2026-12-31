import type { UseQueryResult } from '@tanstack/react-query';

type Loading = Pick<UseQueryResult, 'error' | 'isLoadingError'>;

export const findLoadError = (...queries: readonly Loading[]): Error | null =>
  queries.find(({ isLoadingError }) => isLoadingError)?.error ?? null;
