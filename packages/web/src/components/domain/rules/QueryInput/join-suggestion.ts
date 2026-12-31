import type { QueryCompletion } from '@budget/core';
import type { QuerySuggestion } from './types.ts';

const ENDS_OPEN = /(^|[\s([])$/;
const STARTS_CLOSED = /^([\s,\])]|$)/;

interface JoinInput {
  readonly text: string;
  readonly completion: Pick<QueryCompletion, 'from' | 'to'>;
  readonly suggestion: Pick<QuerySuggestion, 'insert'>;
}

const getGapBetween = (before: string, after: string) => (ENDS_OPEN.test(before) || STARTS_CLOSED.test(after) ? '' : ' ');

export function joinSuggestion({ text, completion: { from, to }, suggestion: { insert } }: JoinInput) {
  const start = text.slice(0, from);
  const taken = `${start}${getGapBetween(start, insert)}${insert}`;
  const rest = text.slice(to).trimStart();
  return { text: `${taken}${getGapBetween(taken, rest)}${rest}`, cursor: taken.length };
}
