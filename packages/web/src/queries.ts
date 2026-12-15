import { currentMonth, addMonths, type Month } from '@budget/core';
import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { client, unwrap } from './api.ts';
import { notifyError, notifySuccess } from './notify.ts';

/** Rows fetched per page of transactions. */
export const TRANSACTION_PAGE_SIZE = 100;

export interface TransactionFilters {
  accountId?: string;
  uncategorised?: boolean;
  recurringId?: string;
}

/** Drops unset filters, so the same list always has the same cache key. */
const normalise = ({ accountId, uncategorised, recurringId }: TransactionFilters): TransactionFilters => ({
  ...(accountId ? { accountId } : {}),
  ...(uncategorised ? { uncategorised } : {}),
  ...(recurringId ? { recurringId } : {}),
});

/** The data each page reads, keyed so that pages share it and prefetches land where pages look. */
export const queries = {
  accounts: () => queryOptions({ queryKey: ['accounts'], queryFn: () => unwrap(client.accounts.$get()) }),
  categories: () => queryOptions({ queryKey: ['categories'], queryFn: () => unwrap(client.categories.$get()) }),
  budget: (month: Month) =>
    queryOptions({ queryKey: ['budget', month], queryFn: () => unwrap(client.budget[':month'].$get({ param: { month } })) }),
  bankStatus: () => queryOptions({ queryKey: ['bank-status'], queryFn: () => unwrap(client.bank.status.$get()) }),
  rules: () => queryOptions({ queryKey: ['rules'], queryFn: () => unwrap(client.rules.$get()) }),
  recurring: () => queryOptions({ queryKey: ['recurring'], queryFn: () => unwrap(client.recurring.$get()) }),
  transactions: (filters: TransactionFilters) =>
    infiniteQueryOptions({
      queryKey: ['transactions', normalise(filters)],
      queryFn: ({ pageParam }) =>
        unwrap(
          client.transactions.$get({
            query: {
              limit: String(TRANSACTION_PAGE_SIZE),
              ...(pageParam ? { cursor: pageParam } : {}),
              ...(filters.accountId ? { accountId: filters.accountId } : {}),
              ...(filters.uncategorised ? { uncategorised: 'true' as const } : {}),
              ...(filters.recurringId ? { recurringId: filters.recurringId } : {}),
            },
          }),
        ),
      initialPageParam: null as string | null,
      getNextPageParam: (last) => last.nextCursor,
    }),
};

export const useAccounts = () => useQuery(queries.accounts());
export const useCategories = () => useQuery(queries.categories());
export const useBudget = (month: Month) => useQuery(queries.budget(month));
export const useBankStatus = () => useQuery(queries.bankStatus());
export const useRules = () => useQuery(queries.rules());
export const useRecurring = () => useQuery(queries.recurring());
export const useTransactions = (filters: TransactionFilters) => useInfiniteQuery(queries.transactions(filters));

/** What each page shows, so it can be fetched before you get there. */
export const ROUTE_DATA: Record<string, (queryClient: QueryClient) => Promise<unknown>[]> = {
  '/': (queryClient) => [-1, 0, 1].map((delta) => queryClient.prefetchQuery(queries.budget(addMonths(currentMonth(), delta)))),
  '/accounts': (queryClient) => [queryClient.prefetchQuery(queries.accounts()), queryClient.prefetchQuery(queries.bankStatus())],
  '/transactions': (queryClient) => [
    queryClient.prefetchInfiniteQuery(queries.transactions({})),
    queryClient.prefetchQuery(queries.categories()),
    queryClient.prefetchQuery(queries.recurring()),
  ],
  '/rules': (queryClient) => [queryClient.prefetchQuery(queries.rules()), queryClient.prefetchQuery(queries.categories())],
  '/scheduled': (queryClient) => [queryClient.prefetchQuery(queries.recurring()), queryClient.prefetchQuery(queries.categories())],
  '/categories': (queryClient) => [queryClient.prefetchQuery(queries.categories())],
};

/** Fetches what every page needs, so moving around the app never waits. Fresh data is left alone. */
export function prefetchEverything(queryClient: QueryClient) {
  return Promise.all(Object.values(ROUTE_DATA).flatMap((load) => load(queryClient)));
}

export interface OptimisticOptions<TInput, TResult> {
  mutationFn: (input: TInput) => Promise<TResult>;
  /** The cached data the write affects. It is refreshed from the server once writes settle. */
  affects: QueryKey[];
  /** Changes the cached data as if the write had already worked. */
  update: (queryClient: QueryClient, input: TInput) => void;
}

/**
 * A write that shows its result straight away. The cache is changed first;
 * if the server refuses, the change is rolled back and the error shown.
 * Once no other writes are in flight, the affected data is refetched so the
 * screen settles on what the server holds.
 */
export function useOptimistic<TInput, TResult>(options: OptimisticOptions<TInput, TResult>) {
  const queryClient = useQueryClient();
  const keys = options.affects;
  return useMutation({
    mutationFn: options.mutationFn,
    onMutate: async (input: TInput) => {
      await Promise.all(keys.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      const snapshot = keys.flatMap((queryKey) => queryClient.getQueriesData({ queryKey }));
      options.update(queryClient, input);
      return { snapshot };
    },
    onError: (error, _input, context) => {
      // onMutate only throws on a bug, and then there is nothing to roll back.
      for (const [queryKey, data] of (context as { snapshot: [QueryKey, unknown][] }).snapshot) {
        queryClient.setQueryData(queryKey, data);
      }
      notifyError(error);
    },
    onSettled: () => {
      // Refetching while another write is in flight would briefly undo that write on screen.
      if (queryClient.isMutating() > 1) return;
      for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey });
    },
  });
}

const SYNC_KEY = ['sync-account'];

/** Everything a bank sync or a rules run can change. */
export const IMPORTED_DATA: QueryKey[] = [['transactions'], ['accounts'], ['budget'], ['recurring']];

/**
 * Syncs an account with its bank. The outcome is reported from the hook rather
 * than the page, so it still shows if you have moved to another page.
 */
export function useSyncAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: SYNC_KEY,
    mutationFn: (id: string) => unwrap(client.accounts[':id'].sync.$post({ param: { id } })),
    onSuccess: ({ imported }) => notifySuccess(`Imported ${imported} new transaction${imported === 1 ? '' : 's'}`),
    onError: notifyError,
    onSettled: () => Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

/** The ids of accounts being synced now, wherever the sync was started. */
export const useSyncingAccounts = () =>
  useMutationState({ filters: { mutationKey: SYNC_KEY, status: 'pending' }, select: (m) => m.state.variables as string });
