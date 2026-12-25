import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { QueryClient } from '@tanstack/react-query';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';

export type PersistOptions = Omit<PersistQueryClientOptions, 'queryClient'>;

const DAY_MS = 24 * 60 * 60 * 1000;

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true, staleTime: 60_000, gcTime: DAY_MS } },
  });
}

export const browserCache = (storage: Storage, buster: string): PersistOptions => ({
  persister: createSyncStoragePersister({ storage, key: 'budget.cache', throttleTime: 500 }),
  maxAge: DAY_MS,
  buster,
});
