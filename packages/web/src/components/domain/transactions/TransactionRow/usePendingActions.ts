import { sentOnce } from '#src/offline/sent-once.ts';
import { categorising, itemNamed } from '#src/offline/describe-change.ts';
import { isPending, withShownPayee, type PendingTransaction } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { settleRecent, updateRecent } from '#src/cache/home-lists.ts';
import { isSamePayment, updatePending } from '#src/cache/pending.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import type { CategoryChange } from './category-change.ts';

const parametersOf = ({ accountId, importId }: PendingTransaction) => ({
  param: { accountId, importId },
});

export function useCategorisePending() {
  return useOptimistic({
    mutationFn: ({ payment, ...choice }: CategoryChange & { payment: PendingTransaction }) =>
      unwrap(
        client.pending[':accountId'][':importId'].$put(
          { ...parametersOf(payment), json: choice },
          sentOnce(),
        ),
      ),
    kept: ({ payment, ...choice }, queryClient) => ({
      label: categorising({ queryClient, item: payment, choice }),
    }),
    affects: [['pending'], ['budget'], ['dashboard']],
    scope: 'pending',
    update: (queryClient, { payment, ...choice }) => {
      const change = (item: PendingTransaction) =>
        isSamePayment(item, payment) ? withShownPayee({ ...item, ...choice }) : item;
      updatePending(queryClient, (list) => list.map((item) => change(item)));
      updateRecent(queryClient, (item) => (isPending(item) ? change(item) : item));
    },
  });
}

export function useSettlePending() {
  return useOptimistic({
    mutationFn: (payment: PendingTransaction) =>
      unwrap(
        client.pending[':accountId'][':importId'].settle.$post(parametersOf(payment), sentOnce()),
      ),
    kept: (payment) => ({ label: `Settle ${itemNamed(payment)}` }),
    affects: [['pending'], ['transactions'], ['accounts'], ['budget'], ['dashboard']],
    scope: 'pending',
    update: (queryClient, settled) => {
      updatePending(queryClient, (list) => list.filter((item) => !isSamePayment(item, settled)));
      settleRecent(queryClient, settled);
    },
  });
}
