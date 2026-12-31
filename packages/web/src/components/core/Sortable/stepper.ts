import { movedBy } from './reorder.ts';

export function stepper<Value extends string>(ids: readonly Value[], onReorder: (ids: Value[]) => void) {
  return (id: string, by: -1 | 1) => {
    const next = movedBy({ ids, id, by });
    if (next === null) {
      return null;
    }
    onReorder(next);
    return { position: next.map(String).indexOf(id) + 1, of: next.length };
  };
}
