import type { ExpectedPayment } from '@budget/core';

export const isChanged = ({ date, due, amount, usual, splits }: ExpectedPayment) =>
  date !== due || amount !== usual.amount || splits.length > 0;
