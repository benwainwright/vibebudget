import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { client, unwrap } from './api.ts';

export const useAccounts = () =>
  useQuery({ queryKey: ['accounts'], queryFn: () => unwrap(client.accounts.$get()) });

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: () => unwrap(client.categories.$get()) });

export const useBudget = (month: string) =>
  useQuery({ queryKey: ['budget', month], queryFn: () => unwrap(client.budget[':month'].$get({ param: { month } })) });

export const useBankStatus = () =>
  useQuery({ queryKey: ['bank-status'], queryFn: () => unwrap(client.bank.status.$get()) });

export interface TransactionFilters {
  accountId?: string;
  uncategorised?: boolean;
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
