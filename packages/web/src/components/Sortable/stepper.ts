import { movedBy } from './reorder.ts';

export function stepper(ids: readonly string[], onReorder: (ids: string[]) => void) {
  return (id: string, by: -1 | 1) => {
    const next = movedBy({ ids, id, by });
    if (next) {
      onReorder(next);
    }
  };
}
