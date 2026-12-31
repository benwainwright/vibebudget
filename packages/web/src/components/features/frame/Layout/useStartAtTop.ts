import { useContext, useEffectEvent, useLayoutEffect } from 'react';
import { Returning } from '#src/components/core/FirstRows/returning-context.ts';

import { getPageOf } from './page-of.ts';

export function useStartAtTop(pathname: string) {
  const isReturning = useContext(Returning);
  const page = getPageOf(pathname);
  const startAtTop = useEffectEvent(() => {
    if (!isReturning) {
      document.documentElement.scrollTop = 0;
    }
  });
  useLayoutEffect(() => {
    startAtTop();
  }, [page]);
}
