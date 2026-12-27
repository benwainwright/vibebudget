import { toDecimalString, type Transaction } from '@budget/core';
import { useState } from 'react';
import { toChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';

export function useTransactionFields(transaction: Transaction) {
  const [date, setDate] = useState(transaction.date);
  const [payee, setPayee] = useState(transaction.payee);
  const [memo, setMemo] = useState(transaction.memo);
  const [note, setNote] = useState(transaction.note);
  const [tags, setTags] = useState(transaction.tags);
  const [direction, setDirection] = useState<'outflow' | 'inflow'>(transaction.amount < 0 ? 'outflow' : 'inflow');
  const [amount, setAmount] = useState(toDecimalString(Math.abs(transaction.amount)));
  const [choice, setChoice] = useState(toChoice(transaction.categoryId, transaction.transferAccountId));
  const details = { date, setDate, payee, setPayee, memo, setMemo, note, setNote, tags, setTags };
  const entered = [date, payee, memo, note, tags, direction, amount, choice];
  return { ...details, entered, direction, setDirection, amount, setAmount, choice, setChoice };
}
