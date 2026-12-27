import { isPending, type BulkEditInput } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateRecent } from '#src/cache/home-lists.ts';
import { updateTransactions } from '#src/cache/transaction-lists.ts';
import { sentOnce } from '#src/offline/sent-once.ts';
import { plural } from './plural.ts';
import { useBulk } from './useBulk.ts';
import { withBulkChanges } from './with-bulk-changes.ts';

function showChanges(queryClient: QueryClient, input: BulkEditInput) {
  updateTransactions(queryClient, (transaction) => withBulkChanges(transaction, input));
  updateRecent(queryClient, (item) => (isPending(item) ? item : withBulkChanges(item, input)));
}

export const useBulkEdit = () =>
  useBulk({
    mutationFn: (json: BulkEditInput) => unwrap(client.transactions.bulk.$post({ json }, sentOnce())),
    kept: ({ ids }) => ({ label: `Change ${plural(ids.length)}` }),
    done: 'Changed',
    update: showChanges,
  });
