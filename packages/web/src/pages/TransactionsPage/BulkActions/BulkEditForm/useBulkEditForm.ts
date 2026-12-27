import { useProblems } from '#src/lib/useProblems.ts';
import { inTextOrder } from '@budget/core';
import type { SubmitEvent } from 'react';
import { useTags } from '#src/queries/use-queries.ts';
import { useBulkEdit } from '#src/pages/TransactionsPage/BulkActions/useBulkEdit.ts';
import { bulkChanges, isToTransfer } from './bulk-changes.ts';
import type { BulkEditFormProperties } from './BulkEditForm.tsx';
import { useBulkFields } from './useBulkFields.ts';

export function useBulkEditForm({ selected, onDone }: Pick<BulkEditFormProperties, 'selected' | 'onDone'>) {
  const fields = useBulkFields();
  const { data: known = [] } = useTags();
  const save = useBulkEdit();
  const changes = bulkChanges(fields);
  const { problems, show, isRight } = useProblems({ changes: Object.keys(changes).length === 0 ? 'Fill in what to change' : undefined });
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
    theirTags: [...new Set(selected.flatMap((transaction) => transaction.tags))].toSorted(inTextOrder),
    isToTransfer: isToTransfer(fields.category),
    problem: show(problems.changes),
    submit,
  };
}
