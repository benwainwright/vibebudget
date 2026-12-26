import { sentOnce } from '#src/offline/sent-once.ts';
import type { ScheduledPayment } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateUpcoming } from '#src/cache/home-lists.ts';
import { formatDate } from '#src/lib/format.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { SETTLING_AFFECTS } from '#src/components/OverduePayment/settling-affects.ts';

export function useSettlePayment({ recurringId, date, name }: ScheduledPayment) {
  return useOptimistic({
    mutationFn: async (transactionId: string | null) => {
      const settled = await unwrap(
        client.recurring[':id'].payments[':date'].$post({ param: { id: recurringId, date }, json: { transactionId } }, sentOnce()),
      );
      const done = transactionId === null ? 'Dismissed' : 'Matched';
      notifySuccess(`${done} ${name}, due ${formatDate(date)}. You can undo this on the Scheduled page.`);
      return settled;
    },
    affects: SETTLING_AFFECTS,
    kept: () => ({ label: `Settle ${name}, due ${formatDate(date)}` }),
    update: (queryClient) => {
      updateUpcoming(queryClient, (other) => (other.recurringId === recurringId && other.date === date ? null : other));
    },
  });
}
