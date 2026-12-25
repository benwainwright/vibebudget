import type { RecurringInput as SavedSchedule, RecurringSummary } from '@budget/core';
import { client } from '../../api/client.ts';
import { unwrap } from '../../api/unwrap.ts';
import { updateList } from '../../cache/lists.ts';
import { temporaryId } from '../../cache/temporary-id.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';

const newSummary = (input: SavedSchedule): RecurringSummary => ({
  id: temporaryId(),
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
        ? unwrap(client.recurring[':id'].$patch({ param: { id: series.id }, json: input }))
        : unwrap(client.recurring.$post({ json: input })),
    affects: [['recurring'], ['transactions'], ['budget']],
    update: (queryClient, input) => {
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) =>
          series
            ? list.map((existing) => (existing.id === series.id ? { ...existing, ...input } : existing))
            : [...list, newSummary(input)],
      });
    },
  });
}
