import { useState, type SubmitEvent } from 'react';
import { toDecimalString } from '@budget/core';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { type ScenarioPaymentFormProperties } from './ScenarioPaymentForm.tsx';

export function useScenarioPaymentForm({ edited, today, onSave }: Pick<ScenarioPaymentFormProperties, 'edited' | 'today' | 'onSave'>) {
  const { kind, payment, target, replaces } = edited;
  const [name, setName] = useState(payment.name);
  const [text, setText] = useState(payment.amount === 0 ? '' : toDecimalString(Math.abs(payment.amount)));
  const [frequency, setFrequency] = useState(payment.frequency);
  const [date, setDate] = useState(payment.date);
  const [until, setUntil] = useState(payment.until ?? '');
  const [isSalary, setIsSalary] = useState(payment.isSalary);
  const [fromTarget, setFromTarget] = useState(payment.fromTarget);
  const [problem, setProblem] = useState<string | null>(null);
  const isOnce = frequency === 'once';
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const amount = Math.abs(parseMoneyInput(text) ?? 0);
    if (name.trim() === '') {
      setProblem('Give it a name');
      return;
    }
    if (amount === 0) {
      setProblem('Enter an amount, such as 46 or 12.50');
      return;
    }
    if (!date) {
      setProblem('Choose a date');
      return;
    }
    if (isOnce && date < today) {
      setProblem('Scenarios start from today, so choose a later date');
      return;
    }
    if (!isOnce && until && until < date) {
      setProblem('It must end after the first payment');
      return;
    }
    onSave({
      ...payment,
      name: name.trim(),
      amount: kind === 'income' ? amount : -amount,
      frequency,
      date,
      until: isOnce || !until ? null : until,
      isSalary,
      fromTarget,
    });
  };
  return {
    kind,
    payment,
    target,
    replaces,
    name,
    setName,
    text,
    setText,
    frequency,
    setFrequency,
    date,
    setDate,
    until,
    setUntil,
    isSalary,
    setIsSalary,
    fromTarget,
    setFromTarget,
    problem,
    isOnce,
    submit,
  };
}
