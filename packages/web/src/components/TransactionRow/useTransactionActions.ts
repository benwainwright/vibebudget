import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { updateTransactions } from '../../cache/transaction-lists.ts';
import { withShownPayee, type Split, type Transaction, SPLIT_CATEGORY_ID, isPending, type PendingTransaction } from '@budget/core';
import { updateRecent } from '../../cache/home-lists.ts';
import { updateList, adjustBalance } from '../../cache/lists.ts';

export function useTransactionActions() {
  type Choice = { categoryId: string | null; transferAccountId: string | null };
  const categorise = useOptimistic({
    mutationFn: ({ id, ...changes }: Choice & { id: string }) =>
      unwrap(client.transactions[':id'].$patch({ param: { id }, json: changes })),
    affects: [['transactions'], ['budget'], ['accounts']],
    update: (queryClient, { id, ...changes }) => {
      updateTransactions(queryClient, (transaction) =>
        transaction.id === id ? withShownPayee({ ...transaction, ...changes }) : transaction,
      );
    },
  });
  const split = useOptimistic({
    mutationFn: (input: { id: string; splits: Split[] }) =>
      unwrap(client.transactions[':id'].splits.$put({ param: { id: input.id }, json: { splits: input.splits } })),
    affects: [['transactions'], ['budget'], ['accounts'], ['dashboard']],
    update: (queryClient, { id, splits }) => {
      const change = (transaction: Transaction) =>
        transaction.id === id
          ? withShownPayee({ ...transaction, splits, categoryId: splits.length > 0 ? SPLIT_CATEGORY_ID : null })
          : transaction;
      updateTransactions(queryClient, change);
      updateRecent(queryClient, (item) => (isPending(item) ? item : change(item)));
    },
  });
  const categorisePending = useOptimistic({
    mutationFn: ({ payment, ...choice }: Choice & { payment: PendingTransaction }) =>
      unwrap(
        client.pending[':accountId'][':importId'].$put({
          param: { accountId: payment.accountId, importId: payment.importId },
          json: choice,
        }),
      ),
    affects: [['pending'], ['budget'], ['dashboard']],
    scope: 'pending',
    update: (queryClient, { payment, ...choice }) => {
      const change = (item: PendingTransaction) =>
        item.accountId === payment.accountId && item.importId === payment.importId ? withShownPayee({ ...item, ...choice }) : item;
      for (const [queryKey] of queryClient.getQueriesData({ queryKey: ['pending'] })) {
        updateList<PendingTransaction>({ queryClient, queryKey, change: (list) => list.map((item) => change(item)) });
      }
      updateRecent(queryClient, (item) => (isPending(item) ? change(item) : item));
    },
  });
  const settle = useOptimistic({
    mutationFn: (payment: PendingTransaction) =>
      unwrap(
        client.pending[':accountId'][':importId'].settle.$post({ param: { accountId: payment.accountId, importId: payment.importId } }),
      ),
    affects: [['pending'], ['transactions'], ['accounts'], ['budget']],
    scope: 'pending',
    update: (queryClient, settled) => {
      for (const [queryKey] of queryClient.getQueriesData({ queryKey: ['pending'] })) {
        updateList<PendingTransaction>({
          queryClient,
          queryKey,
          change: (list) => list.filter((item) => item.accountId !== settled.accountId || item.importId !== settled.importId),
        });
      }
    },
  });
  const remove = useOptimistic({
    mutationFn: (transaction: Transaction) => unwrap(client.transactions[':id'].$delete({ param: { id: transaction.id } })),
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring'], ['tags']],
    update: (queryClient, removed) => {
      updateTransactions(queryClient, (transaction) => (transaction.id === removed.id ? null : transaction));
      adjustBalance({ queryClient, accountId: removed.accountId, delta: -removed.amount });
    },
  });
  return {
    categorise: (id: string, choice: Choice) => {
      categorise.mutate({ id, ...choice });
    },
    split: (id: string, splits: Split[]) => {
      split.mutate({ id, splits });
    },
    categorisePending: (payment: PendingTransaction, choice: Choice) => {
      categorisePending.mutate({ payment, ...choice });
    },
    settle: (payment: PendingTransaction) => {
      settle.mutate(payment);
    },
    remove: (transaction: Transaction) => {
      remove.mutate(transaction);
    },
  };
}

export type TransactionActions = ReturnType<typeof useTransactionActions>;
