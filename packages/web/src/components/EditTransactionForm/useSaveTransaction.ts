import { isPending, withShownPayee, type Transaction } from '@budget/core';
import { client } from '../../api/client.ts';
import { unwrap } from '../../api/unwrap.ts';
import { updateRecent } from '../../cache/home-lists.ts';
import { adjustBalance } from '../../cache/lists.ts';
import { updateTransactions } from '../../cache/transaction-lists.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';

export interface TransactionChanges {
  date: string;
  payee?: string;
  memo: string;
  note: string;
  tags: string[];
  amount: number;
  categoryId?: string | null;
  transferAccountId?: string | null;
}

export function useSaveTransaction(transaction: Transaction) {
  return useOptimistic({
    mutationFn: (changes: TransactionChanges) =>
      unwrap(client.transactions[':id'].$patch({ param: { id: transaction.id }, json: changes })),
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring'], ['tags'], ['dashboard']],
    update: (queryClient, changes) => {
      const change = (row: Transaction) => (row.id === transaction.id ? withShownPayee({ ...row, ...changes }) : row);
      updateTransactions(queryClient, change);
      updateRecent(queryClient, (item) => (isPending(item) ? item : change(item)));
      adjustBalance({ queryClient, accountId: transaction.accountId, delta: changes.amount - transaction.amount });
    },
  });
}
