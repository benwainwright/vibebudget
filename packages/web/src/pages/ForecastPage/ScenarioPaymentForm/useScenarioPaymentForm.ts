import { hasText } from '@budget/core';
import { useState, type SubmitEvent } from 'react';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { findProblem } from './find-problem.ts';
import type { ScenarioPaymentFormProperties } from './ScenarioPaymentForm.tsx';
import { usePaymentFields } from './usePaymentFields.ts';

export function useScenarioPaymentForm({ edited, today, onSave }: Pick<ScenarioPaymentFormProperties, 'edited' | 'today' | 'onSave'>) {
  const { kind, payment } = edited;
  const fields = usePaymentFields(payment);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const { name, frequency, date, until, isOnce, isSalary, fromTarget } = fields;
    const amount = Math.abs(parseMoneyInput(fields.text) ?? 0);
    const found = findProblem({ name, amount, date, until, isOnce, today });
    setProblem(found);
    if (hasText(found)) {
      return;
    }
    const when = { frequency, date, until: isOnce || !until ? null : until };
    onSave({ ...payment, ...when, name: name.trim(), amount: kind === 'income' ? amount : -amount, isSalary, fromTarget });
  };
  return { ...edited, ...fields, today, problem, submit };
}
