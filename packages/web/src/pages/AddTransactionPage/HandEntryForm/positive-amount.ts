import type { Minor } from '@budget/core';
import { parseMoneyInput } from '../../../lib/money-input.ts';

export const positiveAmount = (text: string): Minor | null => {
  const amount = parseMoneyInput(text);
  return amount !== null && amount > 0 ? amount : null;
};
