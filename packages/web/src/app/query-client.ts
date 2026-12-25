import { MS_PER_DAY, MS_PER_MINUTE } from '@budget/core';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';

export type PersistOptions = Omit<PersistQueryClientOptions, 'queryClient'>;

const SAVE_AT_MOST_EVERY_MS = 500;

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true, staleTime: MS_PER_MINUTE, gcTime: MS_PER_DAY } },
  });
}

export const browserCache = (storage: Storage, buster: string): PersistOptions => ({
  persister: createAsyncStoragePersister({ storage, key: 'budget.cache', throttleTime: SAVE_AT_MOST_EVERY_MS }),
  maxAge: MS_PER_DAY,
  buster,
});
