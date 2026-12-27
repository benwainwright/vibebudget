import { MS_PER_DAY, MS_PER_MINUTE } from '@budget/core';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient, type Query } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { isUnreachable } from '#src/offline/unreachable-error.ts';
import { isSearch } from '#src/queries/transaction-filters.ts';
import { keptPages } from '#src/offline/kept-pages.ts';

export type PersistOptions = Omit<PersistQueryClientOptions, 'queryClient'>;

const SAVE_AT_MOST_EVERY_MS = 500;
const DAYS_KEPT = 14;
const MOST_LOST_CONNECTIONS = 5;
const KEPT_FOR_MS = DAYS_KEPT * MS_PER_DAY;

const isWorthRetrying = (failures: number, error: Error) =>
  isUnreachable(error) && failures < MOST_LOST_CONNECTIONS;

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: isWorthRetrying,
        retryDelay: 0,
        refetchOnWindowFocus: true,
        staleTime: MS_PER_MINUTE,
        gcTime: KEPT_FOR_MS,
      },
      mutations: { networkMode: 'always' },
    },
  });
}

const isKept = ({ state, queryKey }: Query) => state.status === 'success' && !isSearch(queryKey);

export function browserCache(buster: string): PersistOptions {
  localStorage.removeItem('budget.cache');
  return {
    persister: createAsyncStoragePersister({
      storage: keptPages,
      key: 'cache',
      throttleTime: SAVE_AT_MOST_EVERY_MS,
    }),
    maxAge: KEPT_FOR_MS,
    buster,
    dehydrateOptions: { shouldDehydrateQuery: isKept, shouldDehydrateMutation: () => false },
  };
}
