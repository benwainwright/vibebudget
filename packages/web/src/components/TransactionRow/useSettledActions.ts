import { isPending, SPLIT_CATEGORY_ID, withShownPayee, type Split, type Transaction } from '@budget/core';
import { client } from '../../api/client.ts';
import { unwrap } from '../../api/unwrap.ts';
import { updateRecent } from '../../cache/home-lists.ts';
import { adjustBalance } from '../../cache/lists.ts';
import { updateTransactions } from '../../cache/transaction-lists.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import type { CategoryChange } from './category-change.ts';

export function useCategorise() {
  return useOptimistic({
    mutationFn: ({ id, ...changes }: CategoryChange & { id: string }) =>
      unwrap(client.transactions[':id'].$patch({ param: { id }, json: changes })),
    affects: [['transactions'], ['budget'], ['accounts']],
    update: (queryClient, { id, ...changes }) => {
      updateTransactions(queryClient, (transaction) =>
        transaction.id === id ? withShownPayee({ ...transaction, ...changes }) : transaction,
      );
    },
  });
}

export function useSplit() {
  return useOptimistic({
    mutationFn: ({ id, splits }: { id: string; splits: Split[] }) =>
      unwrap(client.transactions[':id'].splits.$put({ param: { id }, json: { splits } })),
    affects: [['transactions'], ['budget'], ['accounts'], ['dashboard']],
    update: (queryClient, { id, splits }) => {
      const categoryId = splits.length > 0 ? SPLIT_CATEGORY_ID : null;
      const change = (transaction: Transaction) =>
        transaction.id === id ? withShownPayee({ ...transaction, splits, categoryId }) : transaction;
      updateTransactions(queryClient, change);
      updateRecent(queryClient, (item) => (isPending(item) ? item : change(item)));
    },
  });
}

export function useRemoveTransaction() {
  return useOptimistic({
    mutationFn: ({ id }: Transaction) => unwrap(client.transactions[':id'].$delete({ param: { id } })),
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring'], ['tags']],
    update: (queryClient, removed) => {
      updateTransactions(queryClient, (transaction) => (transaction.id === removed.id ? null : transaction));
      adjustBalance({ queryClient, accountId: removed.accountId, delta: -removed.amount });
    },
  });
}
