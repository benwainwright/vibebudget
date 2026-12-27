import { sentOnce } from '#src/offline/sent-once.ts';
import { plural } from '#src/pages/TransactionsPage/BulkActions/plural.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { inTextOrder, isPending, type BulkEditInput } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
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

function showChanges(queryClient: QueryClient, input: BulkEditInput) {
  updateTransactions(queryClient, (transaction) => withBulkChanges(transaction, input));
  updateRecent(queryClient, (item) => (isPending(item) ? item : withBulkChanges(item, input)));
}

export function useBulkEditForm({
  selected,
  onDone,
}: Pick<BulkEditFormProperties, 'selected' | 'onDone'>) {
  const fields = useBulkFields();
  const { data: known = [] } = useTags();
  const save = useBulk({
    mutationFn: (json: BulkEditInput) =>
      unwrap(client.transactions.bulk.$post({ json }, sentOnce())),
    kept: ({ ids }) => ({ label: `Change ${plural(ids.length)}` }),
    done: 'Changed',
    update: showChanges,
  });
  const changes = bulkChanges(fields);
  const { problems, show, isRight } = useProblems({
    changes: Object.keys(changes).length === 0 ? 'Fill in what to change' : undefined,
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    save.mutate({ ids: selected.map((transaction) => transaction.id), ...changes });
    onDone();
  };
  return {
    ...fields,
    knownTags: known.map((item) => item.tag),
    theirTags: [...new Set(selected.flatMap((transaction) => transaction.tags))].toSorted(
      inTextOrder,
    ),
    isToTransfer: isToTransfer(fields.category),
    problem: show(problems.changes),
    submit,
  };
}
