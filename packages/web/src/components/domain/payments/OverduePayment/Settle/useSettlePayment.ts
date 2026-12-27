import { sentOnce } from '#src/offline/sent-once.ts';
import type { ScheduledPayment } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateUpcoming } from '#src/cache/home-lists.ts';
import { formatDate } from '#src/lib/format.ts';
import { notifyUndoable } from '#src/notify/notify.ts';
import { useUndoSettled } from '#src/pages/RecurringPage/useUndoSettled.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { SETTLING_AFFECTS } from '#src/components/domain/payments/OverduePayment/settling-affects.ts';

export function useSettlePayment({ recurringId, date, name }: ScheduledPayment) {
  const undo = useUndoSettled(recurringId);
  return useOptimistic({
    mutationFn: async (transactionId: string | null) => {
      const settled = await unwrap(
        client.recurring[':id'].payments[':date'].$post({ param: { id: recurringId, date }, json: { transactionId } }, sentOnce()),
      );
      const done = transactionId === null ? 'Dismissed' : 'Matched';
      notifyUndoable(`${done} ${name}, due ${formatDate(date)}`, () => {
        undo.mutate(date);
      });
      return settled;
    },
    affects: SETTLING_AFFECTS,
    kept: (transactionId) => ({ label: `${transactionId === null ? 'Dismiss' : 'Match'} ${name}, due ${formatDate(date)}` }),
    update: (queryClient) => {
      updateUpcoming(queryClient, (other) => (other.recurringId === recurringId && other.date === date ? null : other));
    },
  });
}
