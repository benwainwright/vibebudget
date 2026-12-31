import { sendOnce } from '#src/offline/sent-once.ts';
import { getTransactionNamed } from '#src/offline/describe-change.ts';
import type { Transaction } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { HAND_ENTRY_AFFECTS } from '#src/pages/AddTransactionPage/hand-entry-affects.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

const pairWith = async (id: string, bankTransactionId: string) => {
  const paired = await unwrap(client.transactions[':id'].pair.$post({ param: { id }, json: { bankTransactionId } }, sendOnce()));
  notifySuccess('Paired with the bank’s transaction');
  return paired;
};

export function usePairing(id: string, onDone: () => void) {
  const shared = {
    affects: HAND_ENTRY_AFFECTS,
    kept: (_input: unknown, queryClient: QueryClient) => ({
      label: `Sort out ${getTransactionNamed(queryClient, id)}, which you typed in`,
    }),
    update: (queryClient: QueryClient) =>
      queryClient.setQueryData<Transaction[]>(['awaiting'], (list) => list?.filter((transaction) => transaction.id !== id)),
  };
  const pair = useOptimistic({ ...shared, mutationFn: (bankId: string) => pairWith(id, bankId) });
  const keep = useOptimistic({ ...shared, mutationFn: () => unwrap(client.transactions[':id'].keep.$post({ param: { id } }, sendOnce())) });
  const remove = useOptimistic({ ...shared, mutationFn: () => unwrap(client.transactions[':id'].$delete({ param: { id } }, sendOnce())) });
  return {
    pair: pair.mutate,
    keepTyped: () => {
      onDone();
      keep.mutate(undefined);
    },
    removeTyped: () => {
      onDone();
      remove.mutate(undefined);
    },
  };
}
