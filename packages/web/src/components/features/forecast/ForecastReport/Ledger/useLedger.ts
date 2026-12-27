import type { Forecast } from '@budget/core';
import { useDrawnRows } from '#src/components/core/MoreRows/useDrawnRows.ts';

export function useLedger({ events, from, to }: Forecast) {
  const { drawn, showMore } = useDrawnRows(`${from} ${to}`);
  return { events: events.slice(0, drawn), hasMore: drawn < events.length, showMore };
}
