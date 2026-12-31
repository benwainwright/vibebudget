import { useState } from 'react';
import { keptChanges } from '#src/offline/kept-changes.ts';

export function useSignOutWarning(onSignOut: () => void) {
  const [toLose, setToLose] = useState(0);
  return {
    toLose,
    askToSignOut: () => {
      const { length } = keptChanges.all();
      if (length === 0) {
        onSignOut();
      } else {
        setToLose(length);
      }
    },
    keepOpen: () => {
      setToLose(0);
    },
  };
}
