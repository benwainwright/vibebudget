import { INCOME_CATEGORY_ID, toDecimalString, type ExpectedPayment } from '@budget/core';
import { useState } from 'react';
import type { Line } from './change-form-types.ts';

function isMoneyIn({ amount, usual }: ExpectedPayment) {
  const expected = amount ?? usual.amount;
  return expected === null ? usual.isSalary || usual.categoryId === INCOME_CATEGORY_ID : expected > 0;
}

export function useChangeFields(payment: ExpectedPayment) {
  const { due, usual } = payment;
  const [first, ...others] = payment.splits;
  const [date, setDate] = useState(payment.date);
  const [amountText, setAmountText] = useState(payment.amount === null ? '' : toDecimalString(Math.abs(payment.amount)));
  const [restTo, setRestTo] = useState(first ? first.categoryId : usual.categoryId);
  const [lines, setLines] = useState<Line[]>(
    others.map((part) => ({ categoryId: part.categoryId, amount: toDecimalString(Math.abs(part.amount)) })),
  );
  const change = (index: number, patch: Partial<Line>) => {
    setLines(lines.map((line, position) => (position === index ? { ...line, ...patch } : line)));
  };
  const isComesIn = isMoneyIn(payment);
  const sign = isComesIn ? 1 : -1;
  return { due, usual, isComesIn, sign, date, setDate, amountText, setAmountText, restTo, setRestTo, lines, setLines, change };
}
