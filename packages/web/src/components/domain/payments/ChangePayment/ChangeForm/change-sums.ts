import type { Minor, PaymentChangeInput } from '@budget/core';
import {
  partProblems,
  partsAdded,
  splitsFrom,
} from '#src/components/domain/transactions/SplitParts/parts.ts';
import { positiveAmount } from '#src/lib/positive-amount.ts';
import { CHOOSE_DATE, ENTER_AMOUNT } from '#src/lib/problem-texts.ts';
import type { useChangeFields } from './useChangeFields.ts';

type ChangeFields = ReturnType<typeof useChangeFields>;

export function changeSums({
  amountText,
  parts,
  usual,
  date,
}: Pick<ChangeFields, 'amountText' | 'parts' | 'usual' | 'date'>) {
  const isBlank = amountText.trim() === '';
  const size = positiveAmount(amountText);
  const added = partsAdded(parts);
  const onTop =
    usual.amount !== null && size === Math.abs(usual.amount) && added > 0 ? size + added : null;
  const isSplitBlank = isBlank && parts.length > 0;
  const amountProblem = isSplitBlank ? 'Enter the whole amount to split it' : ENTER_AMOUNT;
  return {
    size,
    onTop,
    found: {
      date: date === '' ? CHOOSE_DATE : undefined,
      amount: size === null && (!isBlank || isSplitBlank) ? amountProblem : undefined,
    },
    foundInParts: partProblems({ parts, total: size }),
  };
}

export function changeOf(fields: ChangeFields, size: Minor | null): PaymentChangeInput | null {
  const { date, due, usual, sign, parts } = fields;
  const amount: Minor | null = size === null ? null : sign * size;
  if (parts.length === 0) {
    return date === due && amount === usual.amount ? null : { date, amount, splits: [] };
  }
  const splits = splitsFrom({ parts, total: size, sign }).map((split) => ({
    categoryId: split.categoryId,
    amount: split.amount,
  }));
  return { date, amount, splits: [...splits.slice(-1), ...splits.slice(0, -1)] };
}
