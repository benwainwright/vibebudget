import { requirePresent } from '@budget/core';
import { useHasMouse } from '#src/lib/useHasMouse.ts';
import type { RowProperties } from './row-tools.ts';

export function useCategoryMenu({ category, tools: { onEdit, lineEdits, savedCategory } }: RowProperties) {
  const hasMouse = useHasMouse();
  const saved = savedCategory(category.id);
  const edit = (isDeleting: boolean) => () => {
    onEdit({ kind: 'category', category: requirePresent(saved), isDeleting });
  };
  const deleteTarget = () => {
    lineEdits.deleteTarget(category);
  };
  return {
    hasMouse,
    isDisabled: !saved,
    edit: edit(false),
    remove: edit(true),
    deleteTarget: category.targetRule ? deleteTarget : undefined,
  };
}
