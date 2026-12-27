import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { prefetchEverything, prefetchPage } from '#src/queries/route-data.ts';
import { useHasNoAccounts } from '#src/components/domain/transactions/useCanAdd.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { usePageArrival } from './usePageArrival.ts';
import { isPageAt } from './is-page-at.ts';
import { pageAt } from './page-at.ts';
import { FULL_WIDTH } from './menu-pages.tsx';

export function useLayout() {
  const isNarrow = !useIsAtLeast('md');
  const [opened, setOpened] = useState(false);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  const queryClient = useQueryClient();
  const { pathname, search } = useLocation();
  const page = pageAt(pathname);
  usePageArrival(pathname);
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
    canAdd: !useHasNoAccounts() && isNarrow && !isPageAt('/settings', pathname),
    pathname,
    shownAccount: pathname === '/transactions' ? new URLSearchParams(search).get('accountId') : null,
    page,
    isFullWidth: page !== undefined && FULL_WIDTH.has(page.to),
    warm: (to: string) => () => {
      void prefetchPage(queryClient, to);
    },
  };
}
