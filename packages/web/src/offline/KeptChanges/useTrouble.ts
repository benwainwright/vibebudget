import { reconnectNow } from '#src/offline/connection.ts';
import { keptChanges } from '#src/offline/kept-changes.ts';

export function useTrouble(id: string) {
  return {
    sendAnyway: () => {
      keptChanges.change(id, { trouble: undefined, was: undefined, tries: 0 });
      reconnectNow();
    },
    drop: () => {
      keptChanges.remove([id]);
    },
  };
}
