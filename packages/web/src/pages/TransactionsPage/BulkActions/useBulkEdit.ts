import type { BulkEditInput } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateRecent } from '#src/cache/home-lists.ts';
import { updateTransactions } from '#src/cache/transaction-lists.ts';
import { sendOnce } from '#src/offline/sent-once.ts';
import { formatPlural } from './plural.ts';
import { useBulk } from './useBulk.ts';
import { withBulkChanges } from './with-bulk-changes.ts';

function showChanges(queryClient: QueryClient, input: BulkEditInput) {
  updateTransactions(queryClient, (transaction) => withBulkChanges(transaction, input));
  updateRecent(queryClient, (item) => withBulkChanges(item, input));
}

export const useBulkEdit = () =>
  useBulk({
    mutationFn: (json: BulkEditInput) => unwrap(client.transactions.bulk.$post({ json }, sendOnce())),
    kept: ({ ids }) => ({ label: `Change ${formatPlural(ids.length)}` }),
    done: 'Changed',
    update: showChanges,
  });
