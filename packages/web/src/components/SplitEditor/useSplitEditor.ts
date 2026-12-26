import { required, sum } from '@budget/core';
import { useState, type SubmitEvent } from 'react';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { splitOf, startingLines } from './split-lines.ts';
import type { Line, Properties } from './types.ts';

export function useSplitEditor({ transaction, onSave }: Pick<Properties, 'transaction' | 'onSave'>) {
  const [lines, setLines] = useState<Line[]>(() => startingLines(transaction));
  const parsed = lines.map((line) => (line.amount.trim() === '' ? 0 : parseMoneyInput(line.amount)));
  const left = Math.abs(transaction.amount) - sum(parsed.map((amount) => Math.abs(amount ?? 0)));
  const isValid = lines.length >= 2 && left === 0 && lines.every((line, index) => line.choice !== null && Boolean(parsed.at(index)));
  const change = (index: number, patch: Partial<Line>) => {
    setLines(lines.map((line, position) => (position === index ? { ...line, ...patch } : line)));
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const sign = transaction.amount < 0 ? -1 : 1;
    const amounts = parsed.map((amount) => sign * Math.abs(required(amount)));
    onSave(lines.map((line, index) => splitOf({ line, amount: required(amounts.at(index)) })));
  };
  return { lines, setLines, parsed, left, isValid, change, submit };
}
