import type { QueryClient } from '@tanstack/react-query';
import { useCacheValue } from '#src/offline/useCacheValue.ts';

const isAnythingMissing = (queryClient: QueryClient) =>
  queryClient
    .getQueryCache()
    .findAll({ type: 'active', fetchStatus: 'paused' })
    .some(({ state }) => state.data === undefined);

export const useIsPartMissing = () => useCacheValue(isAnythingMissing);
