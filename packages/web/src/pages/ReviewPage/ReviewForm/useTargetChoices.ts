import { toDecimalString, type TargetSuggestion } from '@budget/core';
import { useState } from 'react';
import { parseMoneyInput } from '#src/lib/money-input.ts';

interface Choice {
  readonly isPicked: boolean;
  readonly text: string;
}

export interface ReviewRow extends Choice {
  readonly suggestion: TargetSuggestion;
  readonly amount: number;
  readonly isWrong: boolean;
}

function buildRow(suggestion: TargetSuggestion, choices: ReadonlyMap<string, Choice>): ReviewRow {
  const { isPicked, text } = choices.get(suggestion.categoryId) ?? { isPicked: false, text: toDecimalString(suggestion.suggested) };
  const amount = parseMoneyInput(text) ?? 0;
  return { suggestion, isPicked, text, amount, isWrong: isPicked && amount <= 0 };
}

export function useTargetChoices(suggestions: readonly TargetSuggestion[]) {
  const [choices, setChoices] = useState<ReadonlyMap<string, Choice>>(new Map());
  const rows = suggestions.map((suggestion) => buildRow(suggestion, choices));
  const picked = rows.filter(({ isPicked }) => isPicked);
  return {
    rows,
    changes: picked.map(({ suggestion: { categoryId }, amount }) => ({ categoryId, amount })),
    isRight: picked.length > 0 && picked.every(({ isWrong }) => !isWrong),
    choose: (categoryId: string, choice: Choice) => {
      setChoices(new Map([...choices, [categoryId, choice]]));
    },
  };
}
