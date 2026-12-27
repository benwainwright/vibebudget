import { columnChoiceSchema, hasText, type TransactionColumn } from '@budget/core';
import { useState } from 'react';
import { signedInPerson } from '#src/lib/signed-in-person.ts';
import type { ColumnWidths } from './column-widths.ts';

interface ColumnChoice {
  readonly hidden: readonly TransactionColumn[];
  readonly widths: ColumnWidths;
}

const AS_THEY_CAME: ColumnChoice = { hidden: [], widths: {} };

const choiceKey = () => `budget.transaction-columns.${signedInPerson()}`;

function savedChoice(): ColumnChoice {
  const saved = localStorage.getItem(choiceKey());
  return (
    (hasText(saved) ? columnChoiceSchema.safeParse(JSON.parse(saved)).data : undefined) ??
    AS_THEY_CAME
  );
}

export function useColumnChoice() {
  const [choice, setChoice] = useState(savedChoice);
  const save = (next: ColumnChoice) => {
    localStorage.setItem(choiceKey(), JSON.stringify(next));
    setChoice(next);
  };
  return {
    ...choice,
    show: (column: TransactionColumn, isShown: boolean) => {
      const others = choice.hidden.filter((name) => name !== column);
      save({ ...choice, hidden: isShown ? others : [...others, column] });
    },
    resize: (widths: ColumnWidths) => {
      save({ ...choice, widths });
    },
    reset: () => {
      save(AS_THEY_CAME);
    },
  };
}
