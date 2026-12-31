import { getValue, type DashboardSection } from '@budget/core';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { useCacheValue } from '#src/offline/useCacheValue.ts';
import { CARD_QUERIES } from './card-queries.ts';
import { keepHeight, computeKeptHeight, type HomeColumns } from './kept-heights.ts';

function isUnanswered(queryClient: QueryClient, queryKey: QueryKey): boolean {
  const state = queryClient.getQueryState(queryKey);
  return state === undefined || (state.status === 'pending' && state.errorUpdateCount === 0);
}

export function useHomeCard(id: DashboardSection) {
  const card = useRef<HTMLDivElement>(null);
  const columns: HomeColumns = useIsAtLeast('lg') ? 'two' : 'one';
  const isLoading = useCacheValue((queryClient) => getValue(CARD_QUERIES, id)().some((queryKey) => isUnanswered(queryClient, queryKey)));
  useEffect(() => {
    const element = card.current;
    if (!element || isLoading) {
      return;
    }
    const observer = new ResizeObserver(() => {
      keepHeight({ columns, id }, element.offsetHeight);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [columns, id, isLoading]);
  return { card, height: isLoading ? computeKeptHeight({ columns, id }) : 0 };
}
