import { sentOnce } from '#src/offline/sent-once.ts';
import { plural } from '#src/pages/TransactionsPage/BulkActions/plural.ts';
import { inTextOrder, isPending, type BulkEditInput } from '@budget/core';
import type { SubmitEvent } from 'react';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateRecent } from '#src/cache/home-lists.ts';
import { updateTransactions } from '#src/cache/transaction-lists.ts';
import { useTags } from '#src/queries/use-queries.ts';
import { useBulk } from '#src/pages/TransactionsPage/BulkActions/useBulk.ts';
import { bulkChanges, isToTransfer } from './bulk-changes.ts';
import type { BulkEditFormProperties } from './BulkEditForm.tsx';
import { useBulkFields } from './useBulkFields.ts';
import { withBulkChanges } from './with-bulk-changes.ts';

export function useBulkEditForm({ selected, onDone }: Pick<BulkEditFormProperties, 'selected' | 'onDone'>) {
  const fields = useBulkFields();
  const { data: known = [] } = useTags();
  const save = useBulk({
    mutationFn: (json: BulkEditInput) => unwrap(client.transactions.bulk.$post({ json }, sentOnce())),
    kept: ({ ids }) => ({ label: `Change ${plural(ids.length)}` }),
    done: 'Changed',
    update: (queryClient, input) => {
      updateTransactions(queryClient, (transaction) => withBulkChanges(transaction, input));
      updateRecent(queryClient, (item) => (isPending(item) ? item : withBulkChanges(item, input)));
    },
  });
  const changes = bulkChanges(fields);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    save.mutate({ ids: selected.map((transaction) => transaction.id), ...changes });
    onDone();
  };
  return {
    ...fields,
    knownTags: known.map((item) => item.tag),
    theirTags: [...new Set(selected.flatMap((transaction) => transaction.tags))].toSorted(inTextOrder),
    isToTransfer: isToTransfer(fields.category),
    isUnchanged: Object.keys(changes).length === 0,
    submit,
  };
}
