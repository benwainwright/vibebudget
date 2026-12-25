import type { PaymentChangeInput } from '@budget/core';
import type { SubmitEvent } from 'react';
import { useCategories } from '../../../queries/use-queries.ts';
import type { ChangeFormProperties } from './change-form-types.ts';
import { changeOf, changeSums, isChangeValid } from './change-sums.ts';
import { isChanged } from './is-changed.ts';
import { useChangeFields } from './useChangeFields.ts';
import { useSaveChange } from './useSaveChange.ts';

export function useChangeForm({ payment, onDone }: ChangeFormProperties) {
  const fields = useChangeFields(payment);
  const sums = changeSums(fields);
  const categories = useCategories();
  const picker = { hideLabel: false, groups: categories.data?.groups ?? [], categories: categories.data?.categories ?? [] };
  const save = useSaveChange(payment);
  const finish = (next: PaymentChangeInput | null) => {
    onDone();
    if (next !== null || isChanged(payment)) {
      save.mutate(next);
    }
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    finish(changeOf(fields, sums));
  };
  return { ...fields, ...sums, isValid: isChangeValid(fields, sums), picker, finish, submit };
}
