import { useState, type SubmitEvent } from 'react';
import { type Line, type Properties } from './SplitEditor.tsx';
import { toChoice, fromChoice } from '../CategorySelect/category-options.tsx';
import { toDecimalString } from '@budget/core';
import { parseMoneyInput } from '../../lib/money-input.ts';

export function useSplitEditor({ transaction, onSave }: Pick<Properties, 'transaction' | 'onSave'>) {
  const sign = transaction.amount < 0 ? -1 : 1;
  const [lines, setLines] = useState<Line[]>(() =>
    transaction.splits.length > 0
      ? transaction.splits.map((split) => ({
          choice: toChoice(split.categoryId, split.transferAccountId),
          amount: toDecimalString(Math.abs(split.amount)),
          payee: split.payee,
        }))
      : [
          {
            choice: toChoice(transaction.categoryId, transaction.transferAccountId),
            amount: toDecimalString(Math.abs(transaction.amount)),
            payee: '',
          },
          { choice: null, amount: '', payee: '' },
        ],
  );
  const parsed = lines.map((line) => (line.amount.trim() === '' ? 0 : parseMoneyInput(line.amount)));
  const total = parsed.reduce<number>((sum, amount) => sum + Math.abs(amount ?? 0), 0);
  const left = Math.abs(transaction.amount) - total;
  const isValid =
    lines.length >= 2 &&
    left === 0 &&
    lines.every((line, index) => line.choice !== null && parsed.at(index) !== null && parsed.at(index) !== 0);
  const change = (index: number, patch: Partial<Line>) => {
    setLines(lines.map((line, position) => (position === index ? { ...line, ...patch } : line)));
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onSave(
      lines.map((line, index) => {
        const { categoryId, transferAccountId } = fromChoice(line.choice);
        return {
          categoryId: categoryId as string,
          transferAccountId,
          amount: sign * Math.abs(parsed.at(index) as number),
          payee: transferAccountId ? '' : line.payee.trim(),
        };
      }),
    );
  };
  return { lines, setLines, parsed, left, isValid, change, submit };
}
