import type { DragEndEvent, UniqueIdentifier } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';

const placeOf = (ids: readonly string[], id: UniqueIdentifier) =>
  ids.findIndex((each) => each === id);

export function reordered<T extends string>(
  ids: readonly T[],
  { active, over }: Pick<DragEndEvent, 'active' | 'over'>,
): T[] {
  return !over || active.id === over.id
    ? [...ids]
    : arrayMove([...ids], placeOf(ids, active.id), placeOf(ids, over.id));
}

export function movedBy<T extends string>({
  ids,
  id,
  by,
}: {
  ids: readonly T[];
  id: string;
  by: -1 | 1;
}): T[] | null {
  const from = placeOf(ids, id);
  const to = from + by;
  return to < 0 || to >= ids.length ? null : arrayMove([...ids], from, to);
}
