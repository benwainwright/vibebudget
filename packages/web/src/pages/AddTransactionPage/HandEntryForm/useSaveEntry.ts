import { sendOnce } from '#src/offline/sent-once.ts';
import { getItemNamed } from '#src/offline/describe-change.ts';
import { showEntry } from './show-entry.ts';
import { requirePresent, SPLIT_CATEGORY_ID, TRANSFER_PAYEE, type Minor, type Transaction } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';
import { HAND_ENTRY_AFFECTS } from '#src/pages/AddTransactionPage/hand-entry-affects.ts';
import { buildFromChoice, isTransferChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { listSplitsFrom } from '#src/components/domain/transactions/SplitParts/parts.ts';
import { describeSavedText } from './saved-text.ts';
import type { Pairing } from './types.ts';
import type { useEntryFields } from './useEntryFields.ts';

export interface Entry extends Pick<
  ReturnType<typeof useEntryFields>,
  'accountId' | 'date' | 'payee' | 'note' | 'tags' | 'choice' | 'parts' | 'direction'
> {
  total: Minor | null;
  id: string;
}

const signOf = ({ direction }: Entry) => (direction === 'outflow' ? -1 : 1);

const listSplitsOf = (entry: Entry) => listSplitsFrom({ ...entry, sign: signOf(entry) });

const getPayeeOf = ({ parts, choice, payee }: Entry) => (parts.length === 0 && isTransferChoice(choice) ? TRANSFER_PAYEE : payee.trim());

const buildWholeOf = ({ parts, choice }: Entry) => buildFromChoice(parts.length > 0 ? null : choice);

const addEntry = (entry: Entry) => {
  const { accountId, date, total, note, tags } = entry;
  const json = {
    accountId: requirePresent(accountId),
    date,
    amount: signOf(entry) * requirePresent(total),
    payee: getPayeeOf(entry),
    note: note.trim(),
    tags,
    ...buildWholeOf(entry),
    splits: listSplitsOf(entry),
  };
  return unwrap(client.transactions['by-hand'].$post({ json }, sendOnce()));
};

const pairEntry = (entry: Entry, { typed, bank }: Pairing) =>
  unwrap(
    client.transactions[':id'].pair.$post(
      { param: { id: typed.id }, json: { bankTransactionId: bank.id, splits: listSplitsOf(entry) } },
      sendOnce(),
    ),
  );

const listTypedIn = (entry: Entry): Transaction => ({
  id: entry.id,
  accountId: requirePresent(entry.accountId),
  date: entry.date,
  amount: signOf(entry) * requirePresent(entry.total),
  payee: getPayeeOf(entry),
  memo: '',
  memoByHand: false,
  note: entry.note.trim(),
  tags: entry.tags,
  ...buildWholeOf(entry),
  ...(entry.parts.length > 0 && { categoryId: SPLIT_CATEGORY_ID }),
  categoryByHand: true,
  source: 'manual',
  recurringId: null,
  splits: listSplitsOf(entry),
});

export function useSaveEntry(pairing: Pairing | undefined) {
  return useOptimistic({
    mutationFn: async (entry: Entry) => {
      if (pairing) {
        await pairEntry(entry, pairing);
        notifySuccess('Paired with the bank’s transaction');
      } else {
        notifySuccess(describeSavedText(await addEntry(entry)));
      }
    },
    affects: HAND_ENTRY_AFFECTS,
    kept: (entry) =>
      pairing
        ? { label: `Pair ${getItemNamed(pairing.typed)} with the bank’s payment` }
        : { label: `Add ${getItemNamed({ payee: getPayeeOf(entry), date: entry.date })}`, makes: entry.id },
    update: (queryClient, entry) => {
      if (!pairing) {
        showEntry(queryClient, listTypedIn(entry));
      }
    },
  });
}
