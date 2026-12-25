import { useState } from 'react';

export function usePicked() {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const pick = (ids: readonly string[], isOn: boolean) => {
    setPicked((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (isOn) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
  };
  const pickNone = () => {
    setPicked(new Set());
  };
  return { picked, pick, pickNone };
}
