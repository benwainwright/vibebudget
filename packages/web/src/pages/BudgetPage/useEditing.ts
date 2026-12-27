import { useState } from 'react';
import type { Editing } from '#src/components/features/budget/CategoryEditor/types.ts';

export function useEditing() {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [isArranging, setIsArranging] = useState(false);
  return { editing, setEditing, isArranging, setIsArranging };
}
