import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { prefetchEverything, prefetchPage } from '#src/queries/route-data.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { useStartAtTop } from './useStartAtTop.ts';
import { PAGES } from './menu-pages.tsx';

const isPageAt = (to: string, pathname: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));

export function useLayout() {
  const isNarrow = !useIsAtLeast('md');
  const [opened, setOpened] = useState(false);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  const queryClient = useQueryClient();
  const { pathname, search } = useLocation();
  useStartAtTop(pathname);
  useEffect(() => {
    void prefetchEverything(queryClient);
  }, [queryClient]);
  return {
    isNarrow,
    opened,
    setOpened,
    close: () => {
      setOpened(false);
    },
    titleSlot,
    setTitleSlot,
    canAdd: isNarrow && !isPageAt('/settings', pathname),
    pathname,
    shownAccount: pathname === '/transactions' ? new URLSearchParams(search).get('accountId') : null,
    page: PAGES.find((item) => isPageAt(item.to, pathname)),
    warm: (to: string) => () => {
      void prefetchPage(queryClient, to);
    },
  };
}
