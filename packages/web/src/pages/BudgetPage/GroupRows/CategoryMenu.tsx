import type { Category, TargetRule } from '@budget/core';
import { RowContextMenu } from '#src/components/core/RowMenu/RowContextMenu.tsx';
import { notifyUndoable } from '#src/notify/notify.ts';
import { categoryItems } from './category-items.tsx';
import type { RowProperties } from './row-tools.ts';

interface CategoryMenuProperties extends RowProperties {
  readonly saved: Category;
}

export function CategoryMenu({
  category,
  saved,
  tools: { onEdit, lineEdits },
}: CategoryMenuProperties) {
  const categoryId = category.id;
  const deleteTarget = (rule: TargetRule) => () => {
    lineEdits.setTarget.mutate({ categoryId, rule: null });
    notifyUndoable(`Deleted the target for ${category.name}`, () => {
      lineEdits.setTarget.mutate({ categoryId, rule });
    });
  };
  const edit = (isDeleting: boolean) => () => {
    onEdit({ kind: 'category', category: saved, isDeleting });
  };
  const items = categoryItems({
    edit: edit(false),
    remove: edit(true),
    deleteTarget: category.targetRule ? deleteTarget(category.targetRule) : undefined,
  });
  return <RowContextMenu items={items} />;
}
