import { isPending, SPLIT_CATEGORY_ID, withShownPayee, type PendingTransaction, type Split, type Transaction } from '@budget/core';
import { client, unwrap } from '../../api.ts';
import { adjustBalance, updateList, updateRecent, updateTransactions } from '../../cache.ts';
import { useOptimistic } from '../../queries.ts';

type Choice = { categoryId: string | null; transferAccountId: string | null };

/** What the list can do to a transaction or pending payment, each shown straight away. */
export function useTransactionActions() {
  const categorise = useOptimistic({
    mutationFn: ({ id, ...changes }: Choice & { id: string }) =>
      unwrap(client.transactions[':id'].$patch({ param: { id }, json: changes })),
    // A transfer adds or takes away its other side, in another account.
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
    // A part that is a transfer adds a transaction in another account.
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
    // What it's spent from changes what each pot should hold, so the pots are brought into line too.
    affects: [['pending'], ['budget'], ['dashboard']],
    scope: 'pending',
    update: (queryClient, { payment, ...choice }) => {
      const change = (item: PendingTransaction) =>
        item.accountId === payment.accountId && item.importId === payment.importId ? withShownPayee({ ...item, ...choice }) : item;
      for (const [queryKey] of queryClient.getQueriesData({ queryKey: ['pending'] })) {
        updateList<PendingTransaction>(queryClient, queryKey, (list) => list.map(change));
      }
      updateRecent(queryClient, (item) => (isPending(item) ? change(item) : item));
    },
  });
  const settle = useOptimistic({
    mutationFn: (payment: PendingTransaction) =>
      unwrap(
        client.pending[':accountId'][':importId'].settle.$post({ param: { accountId: payment.accountId, importId: payment.importId } }),
      ),
    // It moves from pending to the ledger, so into the balance and the budget.
    affects: [['pending'], ['transactions'], ['accounts'], ['budget']],
    // After any category just chosen for it, which would otherwise be lost.
    scope: 'pending',
    update: (queryClient, settled) => {
      for (const [queryKey] of queryClient.getQueriesData({ queryKey: ['pending'] })) {
        updateList<PendingTransaction>(queryClient, queryKey, (list) =>
          list.filter((item) => item.accountId !== settled.accountId || item.importId !== settled.importId),
        );
      }
    },
  });
  const remove = useOptimistic({
    mutationFn: (transaction: Transaction) => unwrap(client.transactions[':id'].$delete({ param: { id: transaction.id } })),
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring'], ['tags']],
    update: (queryClient, removed) => {
      updateTransactions(queryClient, (transaction) => (transaction.id === removed.id ? null : transaction));
      adjustBalance(queryClient, removed.accountId, -removed.amount);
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
