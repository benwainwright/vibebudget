import { sentOnce } from '#src/offline/sent-once.ts';
import { formatDate } from '#src/lib/format.ts';
import type { ExpectedPayment, PaymentChangeInput, RecurringSummary } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateUpcoming } from '#src/cache/home-lists.ts';
import { updateList } from '#src/cache/lists.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { SETTLING_AFFECTS } from '#src/components/domain/payments/OverduePayment/settling-affects.ts';

const withNext = (list: readonly RecurringSummary[], changed: ExpectedPayment) =>
  list.map((series) =>
    series.id === changed.recurringId && series.next?.due === changed.due
      ? { ...series, nextDue: changed.date, next: changed }
      : series,
  );

export function useSaveChange(payment: ExpectedPayment) {
  const { due, usual, recurringId } = payment;
  return useOptimistic({
    mutationFn: (change: PaymentChangeInput | null) => {
      const parameter = { id: recurringId, due };
      const request = client.recurring[':id'].changes[':due'];
      return change
        ? unwrap(request.$put({ param: parameter, json: change }, sentOnce()))
        : unwrap(request.$delete({ param: parameter }, sentOnce()));
    },
    affects: SETTLING_AFFECTS,
    kept: () => ({ label: `Change ${payment.name}, due ${formatDate(due)}` }),
    update: (queryClient, change) => {
      const changed = {
        ...payment,
        ...(change ?? { date: due, amount: usual.amount, splits: [] }),
      };
      updateUpcoming(queryClient, (other) =>
        other.recurringId === recurringId && other.due === due ? changed : other,
      );
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) => withNext(list, changed),
      });
    },
  });
}
