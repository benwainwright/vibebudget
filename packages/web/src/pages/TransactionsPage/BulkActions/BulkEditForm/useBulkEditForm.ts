import { inTextOrder } from '@budget/core';
import type { SubmitEvent } from 'react';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { useTags } from '#src/queries/use-queries.ts';
import { useBulk } from '#src/pages/TransactionsPage/BulkActions/useBulk.ts';
import { bulkChanges, isToTransfer } from './bulk-changes.ts';
import type { BulkEditFormProperties } from './BulkEditForm.tsx';
import { useBulkFields } from './useBulkFields.ts';

export function useBulkEditForm({ selected, onDone }: Pick<BulkEditFormProperties, 'selected' | 'onDone'>) {
  const fields = useBulkFields();
  const { data: known = [] } = useTags();
  const save = useBulk({
    mutationFn: (json: Parameters<typeof client.transactions.bulk.$post>[0]['json']) => unwrap(client.transactions.bulk.$post({ json })),
    done: 'Changed',
    onDone,
  });
  const changes = bulkChanges(fields);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    save.mutate({ ids: selected.map((transaction) => transaction.id), ...changes });
  };
  return {
    ...fields,
    knownTags: known.map((item) => item.tag),
    theirTags: [...new Set(selected.flatMap((transaction) => transaction.tags))].toSorted(inTextOrder),
    isToTransfer: isToTransfer(fields.category),
    isSaving: save.isPending,
    isUnchanged: Object.keys(changes).length === 0,
    submit,
  };
}
