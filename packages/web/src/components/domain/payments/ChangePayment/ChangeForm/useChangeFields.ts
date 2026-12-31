import { INCOME_CATEGORY_ID, toDecimalString, type ExpectedPayment } from '@budget/core';
import { useState } from 'react';
import { buildPartOf, type Part } from '#src/components/domain/transactions/SplitParts/parts.ts';

function isMoneyIn({ amount, usual }: ExpectedPayment) {
  const expected = amount ?? usual.amount;
  return expected === null ? usual.isSalary || usual.categoryId === INCOME_CATEGORY_ID : expected > 0;
}

export function useChangeFields(payment: ExpectedPayment) {
  const { due, usual } = payment;
  const [date, setDate] = useState(payment.date);
  const [amountText, setAmountText] = useState(payment.amount === null ? '' : toDecimalString(Math.abs(payment.amount)));
  const [parts, setParts] = useState<Part[]>(() =>
    [...payment.splits.slice(1), ...payment.splits.slice(0, 1)].map((split) => buildPartOf(split)),
  );
  const isComesIn = isMoneyIn(payment);
  const sign = isComesIn ? 1 : -1;
  const entered = [date, amountText, parts];
  return { entered, due, usual, isComesIn, sign, date, setDate, amountText, setAmountText, parts, setParts };
}
