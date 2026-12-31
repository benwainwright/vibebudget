import { isAwaited } from '#src/lib/is-awaited.ts';
import { getValue, type DashboardSection } from '@budget/core';
import { useQueries } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { CARD_QUERIES } from './card-queries.ts';
import { keepHeight, computeKeptHeight, type HomeColumns } from './kept-heights.ts';

export function useHomeCard(id: DashboardSection) {
  const card = useRef<HTMLDivElement>(null);
  const columns: HomeColumns = useIsAtLeast('lg') ? 'two' : 'one';
  const needs = useQueries({ queries: getValue(CARD_QUERIES, id)().map((queryKey) => ({ queryKey, enabled: false })) });
  const isLoading = needs.some((query) => isAwaited(query));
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
