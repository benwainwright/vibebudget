import { useState } from 'react';

export function useTicked(): {
  ticked: ReadonlySet<string>;
  tick: (ids: readonly string[], isOn: boolean) => void;
  clear: () => void;
} {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const tick = (ids: readonly string[], isOn: boolean) => {
    setTicked((before) => {
      const next = new Set(before);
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
  return {
    ticked,
    tick,
    clear: () => {
      setTicked(new Set());
    },
  };
}
