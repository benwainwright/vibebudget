import type { HistoryShow } from '@budget/core';
import { useInfiniteQuery } from '@tanstack/react-query';
import { queries } from './queries.ts';
import { RUNNING_POLL_MS } from '#src/auto-budget/useAutoBudgetRuns.ts';
import type { historyRequest } from './history-request.ts';

export const useHistory = (show: HistoryShow) =>
  useInfiniteQuery({
    ...queries.history(show),
    refetchInterval: (query) =>
      query.state.data?.pages.some((page) =>
        page.entries.some((entry) => entry.kind === 'auto' && entry.run.status === 'running'),
      ) === true
        ? RUNNING_POLL_MS
        : false,
  });

export type HistoryEntry = InferHistory['entries'][number];

type InferHistory = Awaited<ReturnType<typeof historyRequest>>;
