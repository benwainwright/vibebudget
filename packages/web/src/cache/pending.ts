import type { PendingTransaction } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { updateList } from './lists.ts';

export const isSamePayment = (
  first: Pick<PendingTransaction, 'accountId' | 'importId'>,
  second: Pick<PendingTransaction, 'accountId' | 'importId'>,
) => first.accountId === second.accountId && first.importId === second.importId;

export function updatePending(
  queryClient: QueryClient,
  change: (list: PendingTransaction[]) => PendingTransaction[],
) {
  const lists = queryClient.getQueriesData({ queryKey: ['pending'] });
  for (const [queryKey] of lists) {
    updateList<PendingTransaction>({ queryClient, queryKey, change });
  }
}
