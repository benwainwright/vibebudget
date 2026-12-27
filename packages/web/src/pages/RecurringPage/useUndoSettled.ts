import { sentOnce } from '#src/offline/sent-once.ts';
import { formatDate } from '#src/lib/format.ts';
import type { RecurringSummary } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { SETTLING_AFFECTS } from '#src/components/domain/payments/OverduePayment/settling-affects.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

export function useUndoSettled(id: string) {
  return useOptimistic({
    mutationFn: (date: string) =>
      unwrap(
        client.recurring[':id'].payments[':date'].$delete({ param: { id, date } }, sentOnce()),
      ),
    kept: (date) => ({ label: `Undo settling the payment due ${formatDate(date)}` }),
    affects: SETTLING_AFFECTS,
    update: (queryClient) => {
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) =>
          list.map((other) => (other.id === id ? { ...other, settledByHand: null } : other)),
      });
    },
  });
}
