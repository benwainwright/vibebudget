import { sendOnce } from '#src/offline/sent-once.ts';
import type { RecurringSummary } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { listInOrder, updateList } from '#src/cache/lists.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { useRemoveSchedule } from './useRemoveSchedule.ts';
import { describeEndedToday } from './sorting.ts';

const RECURRING = ['recurring'];

const updateSchedules = (queryClient: QueryClient, change: (list: RecurringSummary[]) => RecurringSummary[]) => {
  updateList<RecurringSummary>({ queryClient, queryKey: RECURRING, change });
};

const useCancelSchedule = () =>
  useOptimistic({
    mutationFn: ({ id, query }: RecurringSummary) =>
      unwrap(client.recurring[':id'].$patch({ param: { id }, json: { query: describeEndedToday(query) } }, sendOnce())),
    kept: ({ name }) => ({ label: `Stop the scheduled payment ${name}` }),
    affects: [RECURRING, ['budget'], ['dashboard'], ['transactions']],
    update: (queryClient, { id }) => {
      updateSchedules(queryClient, (list) =>
        list.map((series) => (series.id === id ? { ...series, query: describeEndedToday(series.query), nextDue: null } : series)),
      );
    },
  });

const useReorderSchedules = () =>
  useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.recurring.order.$put({ json: { ids } }, sendOnce())),
    kept: () => ({ label: 'Reorder the scheduled payments' }),
    affects: [RECURRING],
    update: (queryClient, ids) => {
      updateSchedules(queryClient, (list) => listInOrder(list, ids));
    },
  });

export function useScheduleChanges() {
  return { cancel: useCancelSchedule(), remove: useRemoveSchedule(), reorder: useReorderSchedules() };
}
