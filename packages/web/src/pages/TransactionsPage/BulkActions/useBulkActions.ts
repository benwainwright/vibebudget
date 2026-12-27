import { sentOnce } from '#src/offline/sent-once.ts';
import { plural } from './plural.ts';
import type { Transaction } from '@budget/core';
import { useState } from 'react';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { adjustBalance } from '#src/cache/lists.ts';
import { updateTransactions } from '#src/cache/transaction-lists.ts';
import { useBulk } from './useBulk.ts';

const idsOf = (transactions: readonly Transaction[]) => transactions.map(({ id }) => id);

export function useBulkActions() {
  const [editing, setEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const remove = useBulk({
    mutationFn: (removed: Transaction[]) =>
      unwrap(
        client.transactions['bulk-delete'].$post({ json: { ids: idsOf(removed) } }, sentOnce()),
      ),
    kept: (removed) => ({ label: `Delete ${plural(removed.length)}` }),
    done: 'Deleted',
    update: (queryClient, removed) => {
      const ids = new Set(idsOf(removed));
      updateTransactions(queryClient, (transaction) =>
        ids.has(transaction.id) ? null : transaction,
      );
      for (const { accountId, amount } of removed) {
        adjustBalance({ queryClient, accountId, delta: -amount });
      }
    },
  });
  const openEditor = () => {
    setEditing(true);
  };
  const closeEditor = () => {
    setEditing(false);
  };
  return { editing, openEditor, closeEditor, isDeleting, setIsDeleting, remove };
}
