import type { ScheduledPayment } from '@budget/core';
import { client } from '../../../api/client.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { updateUpcoming } from '../../../cache/home-lists.ts';
import { formatDate } from '../../../lib/format.ts';
import { notifySuccess } from '../../../notify/notify.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { SETTLING_AFFECTS } from '../settling-affects.ts';

export function useSettlePayment({ recurringId, date, name }: ScheduledPayment) {
  return useOptimistic({
    mutationFn: async (transactionId: string | null) => {
      const settled = await unwrap(
        client.recurring[':id'].payments[':date'].$post({ param: { id: recurringId, date }, json: { transactionId } }),
      );
      const done = transactionId === null ? 'Dismissed' : 'Matched';
      notifySuccess(`${done} ${name}, due ${formatDate(date)}. You can undo this on the Scheduled page.`);
      return settled;
    },
    affects: SETTLING_AFFECTS,
    update: (queryClient) => {
      updateUpcoming(queryClient, (other) => (other.recurringId === recurringId && other.date === date ? null : other));
    },
  });
}
