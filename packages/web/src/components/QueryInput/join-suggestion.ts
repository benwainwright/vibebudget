import type { QueryCompletion } from '@budget/core';
import type { QuerySuggestion } from './types.ts';

const OPENS_OR_SPACES = /[\s([]/;
const CLOSES = /^[,\])]/;

interface JoinInput {
  readonly text: string;
  readonly completion: QueryCompletion;
  readonly suggestion: QuerySuggestion;
}

export function joinSuggestion({ text, completion: { from, to }, suggestion: { insert } }: JoinInput) {
  const isJoined = from === 0 || OPENS_OR_SPACES.test(text.charAt(from - 1)) || CLOSES.test(insert);
  const before = text.slice(0, from) + (isJoined ? insert : ` ${insert}`);
  return { text: before + text.slice(to).trimStart(), cursor: before.length };
}
