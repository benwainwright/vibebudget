import { temporaryId } from '#src/cache/temporary-id.ts';
import { isKeptForLater } from '#src/offline/keep-for-later.ts';
import { useState, type SubmitEvent } from 'react';
import { findProblems, isWithoutProblems, leftToSplit } from './find-problems.ts';
import { positiveAmount } from './positive-amount.ts';
import type { HandEntryFormProperties } from './types.ts';
import { useEntryFields } from './useEntryFields.ts';
import { useParts } from './useParts.ts';
import { useSaveEntry } from './useSaveEntry.ts';

export function useHandEntryForm({ accounts, pairing, onDone }: HandEntryFormProperties) {
  const fields = useEntryFields({ accounts, pairing });
  const total = positiveAmount(fields.amount);
  const split = useParts({ pairing, categoryId: fields.categoryId, total });
  const { parts } = split;
  const [isTried, setIsTried] = useState(false);
  const problems = findProblems({ ...fields, total, parts });
  const save = useSaveEntry(pairing);
  const onSettled = (_saved: unknown, failure: Error | null) => {
    if (failure === null || isKeptForLater(failure)) {
      onDone();
    }
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setIsTried(true);
    if (!isWithoutProblems(problems)) {
      return;
    }
    save.mutate({ ...fields, total, parts, id: temporaryId() }, { onSettled });
  };
  const show = (problem: string | undefined) => (isTried ? problem : undefined);
  return { ...fields, ...split, left: leftToSplit({ total, parts }), problems, isSaving: save.isPending, submit, show, pairing, accounts };
}

export type HandEntry = ReturnType<typeof useHandEntryForm>;
