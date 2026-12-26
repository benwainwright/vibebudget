import type { Category, CategoryGroup } from '@budget/core';

import { DeleteButton } from '#src/components/DeleteButton/DeleteButton.tsx';
import { MoveToSelect } from '#src/components/CategoryEditor/MoveToSelect.tsx';
import { useDeleteWithMove } from './useDeleteWithMove.ts';

interface DeleteWithMoveProperties {
  readonly label: string;
  readonly warning: string;
  readonly exclude: (category: Category) => boolean;
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
  readonly onConfirm: (moveTo: string | null) => void;
}

export function DeleteWithMove({ label, warning, exclude, groups, categories, onConfirm }: DeleteWithMoveProperties) {
  const { moveTo, setMoveTo } = useDeleteWithMove();
  return (
    <DeleteButton
      hasLabel
      label={label}
      warning={warning}
      onConfirm={() => {
        onConfirm(moveTo);
      }}
    >
      <MoveToSelect value={moveTo} onChange={setMoveTo} exclude={exclude} groups={groups} categories={categories} />
    </DeleteButton>
  );
}
