import type { Minor } from '@budget/core';
import { parseMoneyInput } from '#src/lib/money-input.ts';

export const findPositiveAmount = (text: string): Minor | null => {
  const amount = parseMoneyInput(text);
  return amount !== null && amount > 0 ? amount : null;
};
