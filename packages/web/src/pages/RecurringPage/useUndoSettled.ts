import type { RecurringSummary } from '@budget/core';
import { client } from '../../api/client.ts';
import { unwrap } from '../../api/unwrap.ts';
import { updateList } from '../../cache/lists.ts';
import { SETTLING_AFFECTS } from '../../components/OverduePayment/settling-affects.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';

export function useUndoSettled(id: string) {
  return useOptimistic({
    mutationFn: (date: string) => unwrap(client.recurring[':id'].payments[':date'].$delete({ param: { id, date } })),
    affects: SETTLING_AFFECTS,
    update: (queryClient) => {
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) => list.map((other) => (other.id === id ? { ...other, settledByHand: null } : other)),
      });
    },
  });
}
