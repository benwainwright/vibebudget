import { useContext, useEffectEvent, useLayoutEffect } from 'react';
import { Returning } from '#src/components/FirstRows/returning-context.ts';

const pageOf = (pathname: string) => (pathname.startsWith('/budget/') ? '/budget' : pathname);

export function useStartAtTop(pathname: string) {
  const isReturning = useContext(Returning);
  const page = pageOf(pathname);
  const startAtTop = useEffectEvent(() => {
    if (!isReturning) {
      document.documentElement.scrollTop = 0;
    }
  });
  useLayoutEffect(() => {
    startAtTop();
  }, [page]);
}
