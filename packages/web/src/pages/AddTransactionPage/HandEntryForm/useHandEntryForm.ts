import type { Account } from '@budget/core';
import { temporaryId } from '#src/cache/temporary-id.ts';
import { isTransferChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { areWithoutProblems } from '#src/components/domain/transactions/SplitParts/parts.ts';
import { transferTargets } from '#src/components/domain/transactions/TransactionRow/transfer-targets.ts';
import { positiveAmount } from '#src/lib/positive-amount.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { isKeptForLater } from '#src/offline/keep-for-later.ts';
import { useState, type SubmitEvent } from 'react';
import { findProblems } from './find-problems.ts';
import type { HandEntryFormProperties } from './types.ts';
import { useEntryFields } from './useEntryFields.ts';
import { useSaveEntry } from './useSaveEntry.ts';

const doneUnlessFailed = (onDone: () => void) => (_saved: unknown, failure: Error | null) => {
  if (failure === null || isKeptForLater(failure)) {
    onDone();
  }
};

const transfersFrom = (accounts: Account[], accountId: string | null) =>
  accounts.some((account) => account.id === accountId && account.bank !== null)
    ? []
    : transferTargets(accounts, accountId);

export function useHandEntryForm({ accounts, pairing, onDone }: HandEntryFormProperties) {
  const fields = useEntryFields({ accounts, pairing });
  const total = positiveAmount(fields.amount);
  const found = findProblems({ ...fields, total });
  const { problems, show, isRight } = useProblems(found.whole);
  const [isTried, setIsTried] = useState(false);
  const save = useSaveEntry(pairing);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setIsTried(true);
    if (isRight() && areWithoutProblems(found.parts)) {
      save.mutate({ ...fields, total, id: temporaryId() }, { onSettled: doneUnlessFailed(onDone) });
    }
  };
  return {
    ...fields,
    total,
    isTransfer: fields.parts.length === 0 && isTransferChoice(fields.choice),
    transferAccounts: transfersFrom(accounts, fields.accountId),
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
