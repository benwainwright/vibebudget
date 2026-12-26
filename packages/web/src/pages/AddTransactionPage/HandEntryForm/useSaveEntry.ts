import { sentOnce } from '#src/offline/sent-once.ts';
import { itemNamed } from '#src/offline/describe-change.ts';
import { showEntry } from './show-entry.ts';
import { required, SPLIT_CATEGORY_ID, type Minor, type Transaction } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { HAND_ENTRY_AFFECTS } from '#src/pages/AddTransactionPage/hand-entry-affects.ts';
import { positiveAmount } from './positive-amount.ts';
import { savedText } from './saved-text.ts';
import type { Pairing, Part } from './types.ts';
import type { useEntryFields } from './useEntryFields.ts';

export interface Entry extends Pick<
  ReturnType<typeof useEntryFields>,
  'accountId' | 'date' | 'payee' | 'note' | 'categoryId' | 'direction'
> {
  total: Minor | null;
  parts: readonly Part[];
  id: string;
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
  return unwrap(client.transactions['by-hand'].$post({ json }, sentOnce()));
};

const pairEntry = (entry: Entry, { typed, bank }: Pairing) =>
  unwrap(
    client.transactions[':id'].pair.$post(
      { param: { id: typed.id }, json: { bankTransactionId: bank.id, splits: splitsOf(entry) } },
      sentOnce(),
    ),
  );

const typedIn = (entry: Entry): Transaction => ({
  id: entry.id,
  accountId: required(entry.accountId),
  date: entry.date,
  amount: signOf(entry) * required(entry.total),
  payee: entry.payee.trim(),
  memo: '',
  memoByHand: false,
  note: entry.note.trim(),
  tags: [],
  categoryId: entry.parts.length > 0 ? SPLIT_CATEGORY_ID : entry.categoryId,
  categoryByHand: true,
  source: 'manual',
  recurringId: null,
  splits: splitsOf(entry).map((part) => ({ ...part, transferAccountId: null })),
  transferAccountId: null,
});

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
    kept: ({ id, payee, date }) =>
      pairing
        ? { label: `Pair ${itemNamed(pairing.typed)} with the bank’s payment` }
        : { label: `Add ${itemNamed({ payee: payee.trim(), date })}`, makes: id },
    update: (queryClient, entry) => {
      if (!pairing) {
        showEntry(queryClient, typedIn(entry));
      }
    },
  });
}
