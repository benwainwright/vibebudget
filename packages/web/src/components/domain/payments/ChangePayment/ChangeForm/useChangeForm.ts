import type { PaymentChangeInput } from '@budget/core';
import { useState, type SubmitEvent } from 'react';
import { areWithoutProblems } from '#src/components/domain/transactions/SplitParts/parts.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import type { ChangeFormProperties } from './change-form-types.ts';
import { changeOf, changeSums } from './change-sums.ts';
import { isChanged } from './is-changed.ts';
import { useChangeFields } from './useChangeFields.ts';
import { useSaveChange } from './useSaveChange.ts';

export function useChangeForm({ payment, onDone }: ChangeFormProperties) {
  const fields = useChangeFields(payment);
  const { found, foundInParts, size, onTop } = changeSums(fields);
  const { problems, show, isRight } = useProblems(found);
  const [isTried, setIsTried] = useState(false);
  const save = useSaveChange(payment);
  const finish = (next: PaymentChangeInput | null) => {
    onDone();
    if (next !== null || isChanged(payment)) {
      save.mutate(next);
    }
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setIsTried(true);
    if (isRight() && areWithoutProblems(foundInParts)) {
      finish(changeOf(fields, size));
    }
  };
  return {
    ...fields,
    size,
    onTop,
    problems,
    show,
    shownParts: isTried ? foundInParts : [],
    finish,
    submit,
  };
}
