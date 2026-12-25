import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { fromChoice } from '../../../../components/CategorySelect/category-options.tsx';
import { KEEP, NONE } from './bulk-choices.ts';
import type { useBulkFields } from './useBulkFields.ts';

type BulkFields = Pick<ReturnType<typeof useBulkFields>, 'category' | 'payee' | 'tagsToAdd' | 'tagsToRemove'>;

export const isToTransfer = (category: string) => fromChoice(category).categoryId === TRANSFER_CATEGORY_ID;

export function bulkChanges({ category, payee, tagsToAdd, tagsToRemove }: BulkFields) {
  const chosen = category === NONE ? { categoryId: null, transferAccountId: null } : fromChoice(category);
  return {
    ...(category !== KEEP && chosen),
    ...(payee.trim() && !isToTransfer(category) && { payee: payee.trim() }),
    ...(tagsToAdd.length > 0 && { addTags: tagsToAdd }),
    ...(tagsToRemove.length > 0 && { removeTags: tagsToRemove }),
  };
}
