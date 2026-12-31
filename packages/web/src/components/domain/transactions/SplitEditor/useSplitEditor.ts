import type { Transaction } from '@budget/core';
import { useState, type SubmitEvent } from 'react';
import { toChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import {
  areWithoutProblems,
  buildPartOf,
  listPartProblems,
  listSplitsFrom,
  startSplit,
  type Part,
} from '#src/components/domain/transactions/SplitParts/parts.ts';
import type { Properties } from './types.ts';

const listStartingParts = ({ splits, categoryId, transferAccountId }: Transaction): Part[] =>
  splits.length > 0 ? splits.map((split) => buildPartOf(split)) : startSplit(toChoice(categoryId, transferAccountId));

export function useSplitEditor({ transaction, onSave }: Pick<Properties, 'transaction' | 'onSave'>) {
  const [parts, setParts] = useState(() => listStartingParts(transaction));
  const [isTried, setIsTried] = useState(false);
  const total = Math.abs(transaction.amount);
  const problems = listPartProblems({ parts, total });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setIsTried(true);
    if (areWithoutProblems(problems)) {
      onSave(listSplitsFrom({ parts, total, sign: transaction.amount < 0 ? -1 : 1 }));
    }
  };
  return { parts, setParts, total, problems: isTried ? problems : [], submit };
}
