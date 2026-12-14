import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { client, unwrap } from './api.ts';
import { notifyError, notifySuccess } from './notify.ts';

export const useAccounts = () =>
  useQuery({ queryKey: ['accounts'], queryFn: () => unwrap(client.accounts.$get()) });

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: () => unwrap(client.categories.$get()) });

export const useBudget = (month: string) =>
  useQuery({ queryKey: ['budget', month], queryFn: () => unwrap(client.budget[':month'].$get({ param: { month } })) });

export const useBankStatus = () =>
  useQuery({ queryKey: ['bank-status'], queryFn: () => unwrap(client.bank.status.$get()) });

export const useRules = () => useQuery({ queryKey: ['rules'], queryFn: () => unwrap(client.rules.$get()) });

export const useRecurring = () => useQuery({ queryKey: ['recurring'], queryFn: () => unwrap(client.recurring.$get()) });

export interface TransactionFilters {
  accountId?: string;
  uncategorised?: boolean;
  recurringId?: string;
}

export const useTransactions = (filters: TransactionFilters) =>
  useQuery({
    queryKey: ['transactions', filters],
    queryFn: () =>
      unwrap(
        client.transactions.$get({
          query: {
            ...(filters.accountId ? { accountId: filters.accountId } : {}),
            ...(filters.uncategorised ? { uncategorised: 'true' as const } : {}),
            ...(filters.recurringId ? { recurringId: filters.recurringId } : {}),
          },
        }),
      ),
  });

/**
 * A mutation that refreshes everything afterwards. Budget numbers depend on
 * almost every piece of data, so refetching it all keeps the screen honest.
 */
export function useAction<TInput, TResult>(action: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: action, onSettled: () => queryClient.invalidateQueries() });
}

const SYNC_KEY = ['sync-account'];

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
    onSettled: () => queryClient.invalidateQueries(),
  });
}

/** The ids of accounts being synced now, wherever the sync was started. */
export const useSyncingAccounts = () =>
  useMutationState({ filters: { mutationKey: SYNC_KEY, status: 'pending' }, select: (m) => m.state.variables as string });
