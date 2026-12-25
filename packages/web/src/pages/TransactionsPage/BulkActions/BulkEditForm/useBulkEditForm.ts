import { useState, type SubmitEvent } from 'react';
import { KEEP, NONE, type BulkEditFormProperties } from './BulkEditForm.tsx';
import { useBulk } from '../useBulk.ts';
import { client } from '../../../../api/client.ts';
import { unwrap } from '../../../../api/unwrap.ts';
import { inTextOrder, TRANSFER_CATEGORY_ID } from '@budget/core';
import { fromChoice } from '../../../../components/CategorySelect/category-options.tsx';

export function useBulkEditForm({ selected, onDone }: Pick<BulkEditFormProperties, 'selected' | 'onDone'>) {
  const [category, setCategory] = useState(KEEP);
  const [payee, setPayee] = useState('');
  const [tagsToAdd, setAddTags] = useState<string[]>([]);
  const [tagsToRemove, setRemoveTags] = useState<string[]>([]);
  const save = useBulk({
    mutationFn: (json: Parameters<typeof client.transactions.bulk.$post>[0]['json']) => unwrap(client.transactions.bulk.$post({ json })),
    done: 'Changed',
    onDone,
  });
  const theirTags = [...new Set(selected.flatMap((transaction) => transaction.tags))].toSorted(inTextOrder);
  const isToTransfer = fromChoice(category).categoryId === TRANSFER_CATEGORY_ID;
  const changes = {
    ...(category !== KEEP && (category === NONE ? { categoryId: null, transferAccountId: null } : fromChoice(category))),
    ...(payee.trim() && !isToTransfer && { payee: payee.trim() }),
    ...(tagsToAdd.length > 0 && { addTags: tagsToAdd }),
    ...(tagsToRemove.length > 0 && { removeTags: tagsToRemove }),
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    save.mutate({ ids: selected.map((transaction) => transaction.id), ...changes });
  };
  return {
    category,
    setCategory,
    payee,
    setPayee,
    tagsToAdd,
    setAddTags,
    tagsToRemove,
    setRemoveTags,
    save,
    theirTags,
    isToTransfer,
    changes,
    submit,
  };
}
