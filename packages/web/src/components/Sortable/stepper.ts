import { movedBy } from './reorder.ts';

export function stepper<T extends string>(ids: readonly T[], onReorder: (ids: T[]) => void) {
  return (id: string, by: -1 | 1) => {
    const next = movedBy({ ids, id, by });
    if (next === null) {
      return null;
    }
    onReorder(next);
    return { position: next.findIndex((each) => each === id) + 1, of: next.length };
  };
}
