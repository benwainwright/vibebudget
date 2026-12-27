import { toDecimalString, type ScenarioPayment } from '@budget/core';
import { useState } from 'react';

export function usePaymentFields(payment: ScenarioPayment) {
  const [name, setName] = useState(payment.name);
  const [text, setText] = useState(payment.amount === 0 ? '' : toDecimalString(Math.abs(payment.amount)));
  const [frequency, setFrequency] = useState(payment.frequency);
  const [date, setDate] = useState(payment.date);
  const [until, setUntil] = useState(payment.until ?? '');
  const [isSalary, setIsSalary] = useState(payment.isSalary);
  const [fromTarget, setFromTarget] = useState(payment.fromTarget);
  const what = { name, setName, text, setText, isSalary, setIsSalary, fromTarget, setFromTarget };
  const entered = [name, text, frequency, date, until, isSalary, fromTarget];
  return { ...what, entered, frequency, setFrequency, isOnce: frequency === 'once', date, setDate, until, setUntil };
}

export type PaymentFields = ReturnType<typeof usePaymentFields>;
