import {
  toChoice,
  fromChoice,
} from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { useState, type SubmitEvent } from 'react';
import { type PendingFormProperties } from './PendingForm.tsx';

export function usePendingForm({
  payment,
  actions,
  onDone,
}: Pick<PendingFormProperties, 'payment' | 'actions' | 'onDone'>) {
  const before = toChoice(payment.categoryId, payment.transferAccountId);
  const [choice, setChoice] = useState(before);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (choice !== before) {
      actions.categorisePending(payment, fromChoice(choice));
    }
    onDone();
  };
  return { choice, setChoice, submit };
}
