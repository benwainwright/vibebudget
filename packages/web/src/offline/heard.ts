import { heardTimesSchema, hasText, valueIfKnown } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';

const HEARD_KEY = 'budget.last.heard';

const FIGURES = new Set<unknown>([
  'budget',
  'dashboard',
  'transactions',
  'accounts',
  'pending',
  'recurring',
  'reports',
  'history',
]);

function heardTimes() {
  const saved = localStorage.getItem(HEARD_KEY);
  return hasText(saved) ? heardTimesSchema.parse(JSON.parse(saved)) : {};
}

function hear(queryClient: QueryClient, queryHash: string) {
  const known = new Set(
    queryClient
      .getQueryCache()
      .getAll()
      .map((query) => query.queryHash),
  );
  const others = Object.entries(heardTimes()).filter(([hash]) => known.has(hash));
  localStorage.setItem(
    HEARD_KEY,
    JSON.stringify({ ...Object.fromEntries(others), [queryHash]: Date.now() }),
  );
}

export const watchWhatIsHeard = (queryClient: QueryClient): (() => void) =>
  queryClient.getQueryCache().subscribe((event) => {
    if (
      event.type === 'updated' &&
      event.action.type === 'success' &&
      event.action.manual !== true
    ) {
      hear(queryClient, event.query.queryHash);
    }
  });

export function oldestShown(queryClient: QueryClient): number | null {
  const times = heardTimes();
  const shown = queryClient
    .getQueryCache()
    .findAll({
      type: 'active',
      predicate: ({ queryKey, state }) => FIGURES.has(queryKey[0]) && state.data !== undefined,
    });
  return shown.length === 0
    ? null
    : Math.min(
        ...shown.map(
          ({ queryHash, state }) => valueIfKnown(times, queryHash) ?? state.dataUpdatedAt,
        ),
      );
}
