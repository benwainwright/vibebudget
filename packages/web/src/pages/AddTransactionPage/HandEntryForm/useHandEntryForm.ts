import type { Account } from '@budget/core';
import { getTemporaryId } from '#src/cache/temporary-id.ts';
import { isTransferChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { areWithoutProblems } from '#src/components/domain/transactions/SplitParts/parts.ts';
import { listTransferTargets } from '#src/components/domain/transactions/TransactionRow/transfer-targets.ts';
import { findPositiveAmount } from '#src/lib/positive-amount.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { isKeptForLater } from '#src/offline/keep-for-later.ts';
import { useState, type SubmitEvent } from 'react';
import { findProblems } from './find-problems.ts';
import type { HandEntryFormProperties } from './types.ts';
import { useEntryFields } from './useEntryFields.ts';
import { useSaveEntry } from './useSaveEntry.ts';

const createDoneUnlessFailed = (onDone: () => void) => (_saved: unknown, failure: Error | null) => {
  if (failure === null || isKeptForLater(failure)) {
    onDone();
  }
};

const listTransfersFrom = (accounts: Account[], accountId: string | null) =>
  accounts.some((account) => account.id === accountId && account.bank !== null) ? [] : listTransferTargets(accounts, accountId);

export function useHandEntryForm({ accounts, pairing, onDone }: HandEntryFormProperties) {
  const fields = useEntryFields({ accounts, pairing });
  const total = findPositiveAmount(fields.amount);
  const found = findProblems({ ...fields, total });
  const { problems, show, isRight } = useProblems(found.whole);
  const [isTried, setIsTried] = useState(false);
  const save = useSaveEntry(pairing);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setIsTried(true);
    if (isRight() && areWithoutProblems(found.parts)) {
      save.mutate({ ...fields, total, id: getTemporaryId() }, { onSettled: createDoneUnlessFailed(onDone) });
    }
  };
  return {
    ...fields,
    total,
    isTransfer: fields.parts.length === 0 && isTransferChoice(fields.choice),
    transferAccounts: listTransfersFrom(accounts, fields.accountId),
    problems,
    partProblems: isTried ? found.parts : [],
    isSaving: save.isPending,
    submit,
    show,
    pairing,
    accounts,
  };
}

export type HandEntry = ReturnType<typeof useHandEntryForm>;
