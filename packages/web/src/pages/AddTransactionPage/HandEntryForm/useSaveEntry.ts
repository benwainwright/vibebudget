import { sentOnce } from '#src/offline/sent-once.ts';
import { itemNamed } from '#src/offline/describe-change.ts';
import { showEntry } from './show-entry.ts';
import {
  required,
  SPLIT_CATEGORY_ID,
  TRANSFER_PAYEE,
  type Minor,
  type Transaction,
} from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { HAND_ENTRY_AFFECTS } from '#src/pages/AddTransactionPage/hand-entry-affects.ts';
import {
  fromChoice,
  isTransferChoice,
} from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { splitsFrom } from '#src/components/domain/transactions/SplitParts/parts.ts';
import { savedText } from './saved-text.ts';
import type { Pairing } from './types.ts';
import type { useEntryFields } from './useEntryFields.ts';

export interface Entry extends Pick<
  ReturnType<typeof useEntryFields>,
  'accountId' | 'date' | 'payee' | 'note' | 'choice' | 'parts' | 'direction'
> {
  total: Minor | null;
  id: string;
}

const signOf = ({ direction }: Entry) => (direction === 'out' ? -1 : 1);

const splitsOf = (entry: Entry) => splitsFrom({ ...entry, sign: signOf(entry) });

const payeeOf = ({ parts, choice, payee }: Entry) =>
  parts.length === 0 && isTransferChoice(choice) ? TRANSFER_PAYEE : payee.trim();

const wholeOf = ({ parts, choice }: Entry) => fromChoice(parts.length > 0 ? null : choice);

const addEntry = (entry: Entry) => {
  const { accountId, date, total, note } = entry;
  const json = {
    accountId: required(accountId),
    date,
    amount: signOf(entry) * required(total),
    payee: payeeOf(entry),
    note: note.trim(),
    ...wholeOf(entry),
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
  payee: payeeOf(entry),
  memo: '',
  memoByHand: false,
  note: entry.note.trim(),
  tags: [],
  ...wholeOf(entry),
  ...(entry.parts.length > 0 && { categoryId: SPLIT_CATEGORY_ID }),
  categoryByHand: true,
  source: 'manual',
  recurringId: null,
  splits: splitsOf(entry),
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
    kept: (entry) =>
      pairing
        ? { label: `Pair ${itemNamed(pairing.typed)} with the bank’s payment` }
        : {
            label: `Add ${itemNamed({ payee: payeeOf(entry), date: entry.date })}`,
            makes: entry.id,
          },
    update: (queryClient, entry) => {
      if (!pairing) {
        showEntry(queryClient, typedIn(entry));
      }
    },
  });
}
