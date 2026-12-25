import type { PendingTransaction, Transaction } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '../../../api/client.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { notifySuccess } from '../../../notify/notify.ts';
import { HAND_ENTRY_AFFECTS } from '../../../pages/AddTransactionPage/hand-entry-affects.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';

const pairWith = async (id: string, bankTransactionId: string) => {
  const paired = await unwrap(client.transactions[':id'].pair.$post({ param: { id }, json: { bankTransactionId } }));
  notifySuccess('Paired with the bank’s transaction');
  return paired;
};

const pairWithPending = async (id: string, { accountId, importId }: PendingTransaction) => {
  const paired = await unwrap(client.transactions[':id']['pair-pending'].$post({ param: { id }, json: { accountId, importId } }));
  notifySuccess('Paired with the pending payment. It counts once the payment settles.');
  return paired;
};

export function usePairing(id: string) {
  const shared = {
    affects: HAND_ENTRY_AFFECTS,
    update: (queryClient: QueryClient) =>
      queryClient.setQueryData<Transaction[]>(['awaiting'], (list) => list?.filter((transaction) => transaction.id !== id)),
  };
  return {
    pair: useOptimistic({ ...shared, mutationFn: (bankTransactionId: string) => pairWith(id, bankTransactionId) }),
    pairPending: useOptimistic({ ...shared, mutationFn: (payment: PendingTransaction) => pairWithPending(id, payment) }),
    keep: useOptimistic({ ...shared, mutationFn: () => unwrap(client.transactions[':id'].keep.$post({ param: { id } })) }),
    remove: useOptimistic({ ...shared, mutationFn: () => unwrap(client.transactions[':id'].$delete({ param: { id } })) }),
  };
}
