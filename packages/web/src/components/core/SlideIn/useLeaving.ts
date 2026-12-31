import { useState } from 'react';
import type { Leaving } from './leaving.ts';

export function useLeaving() {
  const [isChanged, setIsChanged] = useState(false);
  const [waiting, setWaiting] = useState<{ go: () => void } | null>(null);
  const leave = (go: () => void) => {
    if (isChanged) {
      setWaiting({ go });
    } else {
      go();
    }
  };
  const leaving: Leaving = { report: setIsChanged, leave };
  const keepOpen = () => {
    setWaiting(null);
  };
  const leaveAnyway = () => {
    keepOpen();
    waiting?.go();
  };
  return { leaving, isAsking: waiting !== null, stay: keepOpen, leaveAnyway };
}
