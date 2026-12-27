import { useContext, useEffect, useState } from 'react';
import { LeavingPanel } from './leaving.ts';

export function useEntered(entered: readonly unknown[]) {
  const { report, leave } = useContext(LeavingPanel);
  const now = JSON.stringify(entered);
  const [atFirst] = useState(now);
  const isChanged = now !== atFirst;
  useEffect(() => {
    report(isChanged);
    return () => {
      report(false);
    };
  }, [report, isChanged]);
  return { isChanged, leave };
}
