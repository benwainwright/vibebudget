import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { buildFromChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { KEEP } from './bulk-choices.ts';
import type { useBulkFields } from './useBulkFields.ts';

type BulkFields = Pick<ReturnType<typeof useBulkFields>, 'category' | 'payee' | 'tagsToAdd' | 'tagsToRemove'>;

export const isToTransfer = (category: string | null) => buildFromChoice(category).categoryId === TRANSFER_CATEGORY_ID;

export function buildBulkChanges({ category, payee, tagsToAdd, tagsToRemove }: BulkFields) {
  return {
    ...(category !== KEEP && buildFromChoice(category)),
    ...(payee.trim() && !isToTransfer(category) && { payee: payee.trim() }),
    ...(tagsToAdd.length > 0 && { addTags: tagsToAdd }),
    ...(tagsToRemove.length > 0 && { removeTags: tagsToRemove }),
  };
}
