import { addMonths, listMonths, type Month } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { runQuietly } from '#src/lib/quietly.ts';
import { loadMonthWithOthers } from './load-month-with-others.ts';
import { queries } from './queries.ts';

const CLOSE_BY = 2;
const FETCHED_AROUND = 4;

const listMonthsAround = (month: Month, reach: number) =>
  listMonths(addMonths(month, -reach), addMonths(month, reach)).filter((other) => other !== month);

export async function fetchMonthsNear(queryClient: QueryClient, month: Month) {
  const isOutOfDate = (nearby: Month) => {
    const { queryKey, staleTime = 0 } = queryClient.defaultQueryOptions(queries.budget(nearby));
    const query = queryClient.getQueryCache().find({ queryKey });
    return !query || (query.state.fetchStatus === 'idle' && query.isStaleByTime(Number(staleTime)));
  };
  if (listMonthsAround(month, CLOSE_BY).every((nearby) => !isOutOfDate(nearby))) {
    return;
  }
  const load = (nearby: Month) =>
    runQuietly(queryClient.query({ ...queries.budget(nearby), queryFn: () => loadMonthWithOthers(queryClient, nearby) }));
  await Promise.all(
    listMonthsAround(month, FETCHED_AROUND)
      .filter((nearby) => isOutOfDate(nearby))
      .map((nearby) => load(nearby)),
  );
}
