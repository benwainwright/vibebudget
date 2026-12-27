import { SPLIT_CATEGORY_ID } from '@budget/core';
import { Notice } from '#src/components/core/Notice.tsx';
import { HandEntryForm } from './HandEntryForm/HandEntryForm.tsx';
import type { HandEntryFormProperties } from './HandEntryForm/types.ts';
import type { useAddTransactionPage } from './useAddTransactionPage.ts';

type ChosenFormProperties = Readonly<
  Pick<ReturnType<typeof useAddTransactionPage>, 'pairId' | 'typed' | 'bank'> &
    Pick<HandEntryFormProperties, 'accounts' | 'onDone'>
>;

export function ChosenForm({ pairId, typed, bank, accounts, onDone }: ChosenFormProperties) {
  if (pairId === null) {
    return <HandEntryForm accounts={accounts} onDone={onDone} />;
  }
  if (!bank || typed?.categoryId !== SPLIT_CATEGORY_ID) {
    return (
      <Notice
        type="warning"
        title="That transaction has been paired already, or the bank’s one is no longer there."
      />
    );
  }
  return <HandEntryForm accounts={accounts} pairing={{ typed, bank }} onDone={onDone} />;
}
