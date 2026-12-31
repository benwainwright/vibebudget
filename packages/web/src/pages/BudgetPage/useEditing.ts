import { useState } from 'react';
import type { Editing } from '#src/components/features/budget/CategoryEditor/types.ts';

const isAdding = (editing: Editing | null) => editing?.kind === 'new-category' || editing?.kind === 'new-group';

interface UseEditingInput {
  readonly onAdd: () => void;
}

export function useEditing({ onAdd }: UseEditingInput) {
  const [editingTo, setEditingTo] = useState<Editing | null>(null);
  const [isArranging, setIsArranging] = useState(false);
  const setEditing = (next: Editing | null) => {
    if (isAdding(next)) {
      onAdd();
    }
    setEditingTo(next);
  };
  return { editing: editingTo, setEditing, isArranging, setIsArranging };
}
