import type { ExpectedPayment, PaymentChangeInput, RecurringSummary } from '@budget/core';
import { client } from '../../../api/client.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { updateUpcoming } from '../../../cache/home-lists.ts';
import { updateList } from '../../../cache/lists.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { SETTLING_AFFECTS } from '../../OverduePayment/settling-affects.ts';

const withNext = (list: readonly RecurringSummary[], changed: ExpectedPayment) =>
  list.map((series) =>
    series.id === changed.recurringId && series.next?.due === changed.due ? { ...series, nextDue: changed.date, next: changed } : series,
  );

export function useSaveChange(payment: ExpectedPayment) {
  const { due, usual, recurringId } = payment;
  return useOptimistic({
    mutationFn: (change: PaymentChangeInput | null) => {
      const parameter = { id: recurringId, due };
      const request = client.recurring[':id'].changes[':due'];
      return change ? unwrap(request.$put({ param: parameter, json: change })) : unwrap(request.$delete({ param: parameter }));
    },
    affects: SETTLING_AFFECTS,
    update: (queryClient, change) => {
      const changed = { ...payment, ...(change ?? { date: due, amount: usual.amount, splits: [] }) };
      updateUpcoming(queryClient, (other) => (other.recurringId === recurringId && other.due === due ? changed : other));
      updateList<RecurringSummary>({ queryClient, queryKey: ['recurring'], change: (list) => withNext(list, changed) });
    },
  });
}
