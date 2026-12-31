import { sendOnce } from '#src/offline/sent-once.ts';
import type { RecurringInput as SavedSchedule, RecurringSummary } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { getTemporaryId } from '#src/cache/temporary-id.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

const buildNewSummary = (input: SavedSchedule): RecurringSummary => ({
  id: getTemporaryId(),
  sortOrder: Number.MAX_SAFE_INTEGER,
  matched: 0,
  lastDate: null,
  lastAmount: null,
  nextDue: input.nextDate ?? input.anchorDate,
  next: null,
  settledByHand: null,
  ...input,
});

export function useSaveRecurring(series: RecurringSummary | null) {
  return useOptimistic({
    mutationFn: (input: SavedSchedule) =>
      series
        ? unwrap(client.recurring[':id'].$patch({ param: { id: series.id }, json: input }, sendOnce()))
        : unwrap(client.recurring.$post({ json: input }, sendOnce())),
    kept: ({ name }) => ({ label: `Save the scheduled payment ${name}` }),
    affects: [['recurring'], ['transactions'], ['budget'], ['dashboard']],
    update: (queryClient, input) => {
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) =>
          series
            ? list.map((existing) => (existing.id === series.id ? { ...existing, ...input } : existing))
            : [...list, buildNewSummary(input)],
      });
    },
  });
}
