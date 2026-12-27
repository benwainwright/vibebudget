import type { QueryCompletion } from '@budget/core';
import { useState } from 'react';
import { joinSuggestion } from './join-suggestion.ts';
import type { QuerySuggestion } from './types.ts';

interface Position {
  readonly text: string;
  readonly cursor: number;
}

interface CompletionInput extends Position {
  readonly complete: (text: string, cursor: number) => QueryCompletion;
}

const completeAsIfSpaced = ({ complete, text, cursor }: CompletionInput): QueryCompletion => ({
  ...complete(`${text.slice(0, cursor)} ${text.slice(cursor)}`, cursor + 1),
  from: cursor,
  to: cursor,
});

export function useCompletion({ complete, text, cursor }: CompletionInput) {
  const [taken, setTaken] = useState<Position | null>(null);
  const isJustTaken = taken?.text === text && taken.cursor === cursor;
  const completion = isJustTaken
    ? completeAsIfSpaced({ complete, text, cursor })
    : complete(text, cursor);
  const take = (suggestion: Pick<QuerySuggestion, 'insert'>) => {
    const next = joinSuggestion({ text, completion, suggestion });
    setTaken(next);
    return next;
  };
  return { completion, take };
}
