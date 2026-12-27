import { useOptimistic } from '#src/queries/useOptimistic.ts';
import {
  CATEGORY_ADDITION,
  CATEGORY_CHANGE,
  CATEGORY_MOVE,
  CATEGORY_REMOVAL,
} from './category-edits.ts';
import { GROUP_ADDITION, GROUP_CHANGE, GROUP_ORDER, GROUP_REMOVAL } from './group-edits.ts';

export function useCategoryEdits() {
  return {
    addGroup: useOptimistic(GROUP_ADDITION),
    updateGroup: useOptimistic(GROUP_CHANGE),
    removeGroup: useOptimistic(GROUP_REMOVAL),
    reorderGroups: useOptimistic(GROUP_ORDER),
    addCategory: useOptimistic(CATEGORY_ADDITION),
    updateCategory: useOptimistic(CATEGORY_CHANGE),
    removeCategory: useOptimistic(CATEGORY_REMOVAL),
    moveCategory: useOptimistic(CATEGORY_MOVE),
  };
}

export type CategoryEdits = ReturnType<typeof useCategoryEdits>;
