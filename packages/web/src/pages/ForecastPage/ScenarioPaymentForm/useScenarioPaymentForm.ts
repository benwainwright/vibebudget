import { useProblems } from '#src/lib/useProblems.ts';
import type { SubmitEvent } from 'react';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { findProblems } from './find-problems.ts';
import type { ScenarioPaymentFormProperties } from './ScenarioPaymentForm.tsx';
import { usePaymentFields } from './usePaymentFields.ts';

export function useScenarioPaymentForm({
  edited,
  today,
  onSave,
}: Pick<ScenarioPaymentFormProperties, 'edited' | 'today' | 'onSave'>) {
  const { kind, payment } = edited;
  const fields = usePaymentFields(payment);
  const { name, frequency, date, until, isOnce, isSalary, fromTarget } = fields;
  const amount = Math.abs(parseMoneyInput(fields.text) ?? 0);
  const { problems, show, isRight } = useProblems(
    findProblems({ name, amount, date, until, isOnce, today }),
  );
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    const when = { frequency, date, until: isOnce || !until ? null : until };
    onSave({
      ...payment,
      ...when,
      name: name.trim(),
      amount: kind === 'income' ? amount : -amount,
      isSalary,
      fromTarget,
    });
  };
  return { ...edited, ...fields, today, problems, show, submit };
}
