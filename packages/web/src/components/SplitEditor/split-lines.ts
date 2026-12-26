import { required, toDecimalString, type Minor, type Split, type Transaction, hasText } from '@budget/core';
import { fromChoice, toChoice } from '#src/components/CategorySelect/category-options.tsx';
import type { Line } from './types.ts';

const lineOf = ({ categoryId, transferAccountId, amount, payee }: Split): Line => ({
  choice: toChoice(categoryId, transferAccountId),
  amount: toDecimalString(Math.abs(amount)),
  payee,
});

export function startingLines({ splits, categoryId, transferAccountId, amount }: Transaction): Line[] {
  if (splits.length > 0) {
    return splits.map((split) => lineOf(split));
  }
  return [
    { choice: toChoice(categoryId, transferAccountId), amount: toDecimalString(Math.abs(amount)), payee: '' },
    { choice: null, amount: '', payee: '' },
  ];
}

interface SplitInput {
  line: Line;
  amount: Minor;
}

export function splitOf({ line, amount }: SplitInput): Split {
  const { categoryId, transferAccountId } = fromChoice(line.choice);
  return { categoryId: required(categoryId), transferAccountId, amount, payee: hasText(transferAccountId) ? '' : line.payee.trim() };
}
