import { columnChoiceSchema, hasText, type TransactionColumn } from '@budget/core';
import { useState } from 'react';
import { getSignedInPerson } from '#src/lib/signed-in-person.ts';
import type { ColumnWidths } from './column-widths.ts';

interface ColumnChoice {
  readonly hidden: readonly TransactionColumn[];
  readonly widths: ColumnWidths;
}

const AS_THEY_CAME: ColumnChoice = { hidden: [], widths: {} };

const getChoiceKey = () => `budget.transaction-columns.${getSignedInPerson()}`;

function buildSavedChoice(): ColumnChoice {
  const saved = localStorage.getItem(getChoiceKey());
  return (hasText(saved) ? columnChoiceSchema.safeParse(JSON.parse(saved)).data : undefined) ?? AS_THEY_CAME;
}

export function useColumnChoice() {
  const [choice, setChoice] = useState(buildSavedChoice);
  const save = (next: ColumnChoice) => {
    localStorage.setItem(getChoiceKey(), JSON.stringify(next));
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
