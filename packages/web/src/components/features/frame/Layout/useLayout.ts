import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { prefetchEverything, prefetchPage } from '#src/queries/route-data.ts';
import { useHasNoAccounts } from '#src/components/domain/transactions/useCanAdd.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { usePageArrival } from './usePageArrival.ts';
import { useShownPlace } from './useShownPlace.ts';
import { isPageAt } from './is-page-at.ts';
import { findPageAt } from './page-at.ts';
import { FULL_WIDTH } from './menu-pages.ts';

export function useLayout() {
  const isNarrow = !useIsAtLeast('md');
  const [opened, setOpened] = useState(false);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  const queryClient = useQueryClient();
  const { pathname, path, shownAccount } = useShownPlace();
  const page = findPageAt(path);
  usePageArrival(pathname, path);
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
    shownAccount,
    page,
    isFullWidth: page !== undefined && FULL_WIDTH.has(page.to),
    warm: (to: string) => () => {
      void prefetchPage(queryClient, to);
    },
  };
}
