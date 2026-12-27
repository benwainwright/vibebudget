import { hasText } from '@budget/core';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { IMPORTED_DATA } from '#src/queries/imported-data.ts';

const autoBudgetRunsRequest = () => unwrap(client.budget.auto.runs.$get());

export type AutoBudgetRuns = Awaited<ReturnType<typeof autoBudgetRunsRequest>>;

export type AutoBudgetRunRecord = AutoBudgetRuns['runs'][number];

export const RUNNING_POLL_MS = 3000;

export const LAST_RUN_KEY = 'budget.lastAutoBudgetRun';

export function useAutoBudgetRuns() {
  const queryClient = useQueryClient();
  const runs = useQuery({
    queryKey: ['auto-budget-runs'],
    queryFn: autoBudgetRunsRequest,
    refetchInterval: (query) => (query.state.data?.running === true ? RUNNING_POLL_MS : false),
  });
  const newest = runs.data?.runs.find((run) => run.status !== 'running')?.id;
  useEffect(() => {
    if (!hasText(newest)) {
      return;
    }
    const known = localStorage.getItem(LAST_RUN_KEY);
    localStorage.setItem(LAST_RUN_KEY, newest);
    if (known === null || known === newest) {
      return;
    }
    void Promise.all(
      [...IMPORTED_DATA, ['pots'], ['history']].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  }, [newest, queryClient]);
  return runs;
}
