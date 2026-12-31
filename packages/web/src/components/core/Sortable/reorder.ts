import type { DragEndEvent, UniqueIdentifier } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';

const placeOf = (ids: readonly string[], id: UniqueIdentifier) => ids.indexOf(String(id));

export function reordered<Value extends string>(ids: readonly Value[], { active, over }: Pick<DragEndEvent, 'active' | 'over'>): Value[] {
  return !over || active.id === over.id ? [...ids] : arrayMove([...ids], placeOf(ids, active.id), placeOf(ids, over.id));
}

export function movedBy<Value extends string>({ ids, id, by }: { ids: readonly Value[]; id: string; by: -1 | 1 }): Value[] | null {
  const from = placeOf(ids, id);
  const to = from + by;
  return to < 0 || to >= ids.length ? null : arrayMove([...ids], from, to);
}
