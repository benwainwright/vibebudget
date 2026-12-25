import type { Category, CategoryGroup } from '@budget/core';
import { useState } from 'react';
import { DeleteButton } from '../../DeleteButton/DeleteButton.tsx';
import { MoveToSelect } from '../MoveToSelect/MoveToSelect.tsx';

export function DeleteWithMove({
  label,
  warning,
  exclude,
  groups,
  categories,
  onConfirm,
}: {
  label: string;
  warning: string;
  exclude: (category: Category) => boolean;
  groups: CategoryGroup[];
  categories: Category[];
  onConfirm: (moveTo: string | null) => void;
}) {
  const [moveTo, setMoveTo] = useState<string | null>(null);
  return (
    <DeleteButton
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
