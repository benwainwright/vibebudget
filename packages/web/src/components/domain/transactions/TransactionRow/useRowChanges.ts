import { sendOnce } from '#src/offline/sent-once.ts';
import { editNote, getItemNamed, getTransactionNamed } from '#src/offline/describe-change.ts';
import { SPLIT_CATEGORY_ID, withShownPayee, type Split, type Transaction } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateRecent } from '#src/cache/home-lists.ts';
import { adjustBalance } from '#src/cache/lists.ts';
import { updateTransactions } from '#src/cache/transaction-lists.ts';
import { IMPORTED_DATA } from '#src/queries/imported-data.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import type { CategoryChange } from './category-change.ts';

export function useCategorise() {
  return useOptimistic({
    mutationFn: ({ id, ...changes }: CategoryChange & { id: string }) =>
      unwrap(client.transactions[':id'].$patch({ param: { id }, json: changes }, sendOnce())),
    kept: ({ id, ...changes }, queryClient) => editNote({ queryClient, id, changes }),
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
      unwrap(client.transactions[':id'].splits.$put({ param: { id }, json: { splits } }, sendOnce())),
    kept: ({ id }, queryClient) => ({ label: `Split ${getTransactionNamed(queryClient, id)}` }),
    affects: [['transactions'], ['budget'], ['accounts'], ['dashboard']],
    update: (queryClient, { id, splits }) => {
      const categoryId = splits.length > 0 ? SPLIT_CATEGORY_ID : null;
      const change = (transaction: Transaction) =>
        transaction.id === id ? withShownPayee({ ...transaction, splits, categoryId }) : transaction;
      updateTransactions(queryClient, change);
      updateRecent(queryClient, change);
    },
  });
}

export function useSettle() {
  return useOptimistic({
    mutationFn: ({ id }: Transaction) => unwrap(client.transactions[':id'].settle.$post({ param: { id } }, sendOnce())),
    kept: (transaction) => ({ label: `Settle ${getItemNamed(transaction)}` }),
    affects: [['transactions'], ['dashboard']],
    update: (queryClient, { id }) => {
      const change = (transaction: Transaction) => (transaction.id === id ? { ...transaction, pending: false } : transaction);
      updateTransactions(queryClient, change);
      updateRecent(queryClient, change);
    },
  });
}

export function useRemoveTransaction() {
  return useOptimistic({
    mutationFn: ({ id }: Transaction) => unwrap(client.transactions[':id'].$delete({ param: { id } }, sendOnce())),
    kept: ({ id }, queryClient) => ({ label: `Delete ${getTransactionNamed(queryClient, id)}` }),
    affects: IMPORTED_DATA,
    update: (queryClient, removed) => {
      updateTransactions(queryClient, (transaction) => (transaction.id === removed.id ? null : transaction));
      updateRecent(queryClient, (item) => (item.id === removed.id ? null : item));
      adjustBalance({ queryClient, accountId: removed.accountId, delta: -removed.amount });
    },
  });
}
