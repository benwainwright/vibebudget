import { movedBy } from './reorder.ts';

export function stepper<T extends string>(ids: readonly T[], onReorder: (ids: T[]) => void) {
  return (id: string, by: -1 | 1) => {
    const next = movedBy({ ids, id, by });
    if (next) {
      onReorder(next);
    }
  };
}
