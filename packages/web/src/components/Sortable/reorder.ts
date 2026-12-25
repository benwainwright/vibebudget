import type { DragEndEvent } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';

export function reordered<T extends string>(ids: readonly T[], { active, over }: Pick<DragEndEvent, 'active' | 'over'>): T[] {
  return !over || active.id === over.id ? [...ids] : arrayMove([...ids], ids.indexOf(active.id as T), ids.indexOf(over.id as T));
}

export function movedBy<T extends string>({ ids, id, by }: { ids: readonly T[]; id: T; by: -1 | 1 }): T[] | null {
  const from = ids.indexOf(id);
  const to = from + by;
  return to < 0 || to >= ids.length ? null : arrayMove([...ids], from, to);
}
