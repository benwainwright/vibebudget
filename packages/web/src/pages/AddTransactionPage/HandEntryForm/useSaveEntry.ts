import { required } from '@budget/core';
import type { Minor } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { HAND_ENTRY_AFFECTS } from '#src/pages/AddTransactionPage/hand-entry-affects.ts';
import { positiveAmount } from './positive-amount.ts';
import { savedText } from './saved-text.ts';
import type { Pairing, Part } from './types.ts';
import type { useEntryFields } from './useEntryFields.ts';

interface Entry extends Pick<ReturnType<typeof useEntryFields>, 'accountId' | 'date' | 'payee' | 'note' | 'categoryId' | 'direction'> {
  total: Minor | null;
  parts: readonly Part[];
}

const signOf = ({ direction }: Entry) => (direction === 'out' ? -1 : 1);

const splitsOf = (entry: Entry) =>
  entry.parts.map(({ categoryId, amount, payee }) => ({
    categoryId: required(categoryId),
    amount: signOf(entry) * required(positiveAmount(amount)),
    payee: payee.trim(),
  }));

const addEntry = (entry: Entry) => {
  const { accountId, date, total, payee, note, categoryId, parts } = entry;
  const json = {
    accountId: required(accountId),
    date,
    amount: signOf(entry) * required(total),
    payee: payee.trim(),
    note: note.trim(),
    categoryId: parts.length > 0 ? null : categoryId,
    splits: splitsOf(entry),
  };
  return unwrap(client.transactions['by-hand'].$post({ json }));
};

const pairEntry = (entry: Entry, { typed, bank }: Pairing) =>
  unwrap(client.transactions[':id'].pair.$post({ param: { id: typed.id }, json: { bankTransactionId: bank.id, splits: splitsOf(entry) } }));

export function useSaveEntry(pairing: Pairing | undefined) {
  return useOptimistic({
    mutationFn: async (entry: Entry) => {
      if (pairing) {
        await pairEntry(entry, pairing);
        notifySuccess('Paired with the bank’s transaction');
      } else {
        notifySuccess(savedText(await addEntry(entry)));
      }
    },
    affects: HAND_ENTRY_AFFECTS,
    update: () => undefined,
  });
}
