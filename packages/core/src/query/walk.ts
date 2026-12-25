import type { TransactionSort } from '../types.ts';
import { fieldOf, isKeyword, lower, ORDER_FIELDS, QUERY_FIELDS, type QueryField, type QueryToken } from './language.ts';
import { LONGEST_RELATIVE_WORDS, readRelative, startsRelative } from './relative.ts';

/** How each token reads, for colouring a query as you type it. */
export type QueryRole = 'keyword' | 'field' | 'operator' | 'value' | 'text' | 'bracket' | 'error';

/** What can come next, as a query is read from the start. */
export type QueryState =
  'term' | 'next' | 'operator' | 'value' | 'list' | 'list-value' | 'list-next' | 'by' | 'order-field' | 'direction' | 'end';

/** Where reading a query has got to. */
interface Position {
  state: QueryState;
  /** The field an operator or value is for. */
  field?: QueryField;
  /** Brackets open. */
  open: number;
  /** Where a relative date that isn't finished yet starts, such as `last 3`. */
  phraseStart?: number;
  /** Words still to come of a relative date, such as `months` of `last 3 months`. */
  wordsLeft: number;
}

export interface Walk extends Omit<Position, 'wordsLeft'> {
  roles: QueryRole[];
}

/** What a token turned out to be, and what it changes about the position. */
interface Reading {
  role: QueryRole;
  moves: Partial<Position>;
}

const isWordOrString = ({ kind }: QueryToken): boolean => kind === 'word' || kind === 'string';

/** The words from a token on that could be a relative date, lower case. */
export function relativeWordsFrom(tokens: readonly QueryToken[], index: number): string[] {
  const nearby = tokens.slice(index, index + LONGEST_RELATIVE_WORDS);
  const end = nearby.findIndex((token) => token.kind !== 'word');
  return (end === -1 ? nearby : nearby.slice(0, end)).map((token) => lower(token.value));
}

/** A date or month's relative value, such as `last week`, and whether it's still being typed. */
function relativeFrom(
  tokens: readonly QueryToken[],
  index: number,
  field: QueryField | undefined,
): { used: number; partial: boolean } | null {
  if (field === undefined || !['date', 'month'].includes(QUERY_FIELDS[field].kind)) return null;
  const words = relativeWordsFrom(tokens, index);
  const read = readRelative(words);
  if (read) return { used: read.used, partial: false };
  return index + words.length === tokens.length && startsRelative(words) ? { used: words.length, partial: true } : null;
}

function isStartOfOrder(token: QueryToken, next: QueryToken | undefined): boolean {
  return isKeyword(token, 'order') && (next === undefined || isKeyword(next, 'by'));
}

function isField(token: QueryToken, next: QueryToken | undefined): boolean {
  return fieldOf(token) !== null && (next === undefined || next.kind === 'operator' || isKeyword(next, 'in'));
}

/** Reads a token where a term, or what follows one, goes. */
function readTerm(token: QueryToken, next: QueryToken | undefined, open: number): Reading {
  if (token.kind === 'open') return { role: 'bracket', moves: { state: 'term', open: open + 1 } };
  if (token.kind === 'close') return { role: 'bracket', moves: { state: 'next', open: Math.max(0, open - 1) } };
  if (token.kind === 'operator') return { role: 'operator', moves: { state: 'value', field: undefined } };
  if (isStartOfOrder(token, next)) return { role: 'keyword', moves: { state: 'by' } };
  if (isKeyword(token, 'and') || isKeyword(token, 'or') || isKeyword(token, 'not')) return { role: 'keyword', moves: { state: 'term' } };
  if (isField(token, next))
    return { role: 'field', moves: { state: 'operator', field: fieldOf(token) as NonNullable<ReturnType<typeof fieldOf>> } };
  const isUnreadable = token.kind === 'unknown' || token.unterminated;
  return { role: isUnreadable ? 'error' : isWordOrString(token) ? 'text' : 'bracket', moves: { state: 'next' } };
}

/** Reads a token of `order by`, a field and a direction. */
function readOrder(token: QueryToken, state: 'by' | 'order-field' | 'direction' | 'end'): Reading {
  // Only ever `by`: `order` is a keyword only before it.
  if (state === 'by') return { role: 'keyword', moves: { state: 'order-field' } };
  if (state === 'order-field') {
    return { role: ORDER_FIELDS.includes(lower(token.value) as TransactionSort) ? 'field' : 'error', moves: { state: 'direction' } };
  }
  const isDirection = state === 'direction' && (isKeyword(token, 'asc') || isKeyword(token, 'desc'));
  return { role: isDirection ? 'keyword' : 'error', moves: { state: 'end' } };
}

/** Reads a token of a clause after its field, or null when it can't be part of one. */
function readClause(token: QueryToken, state: QueryState): Reading | null {
  const valueRole = token.unterminated ? 'error' : 'value';
  if (state === 'operator' && token.kind === 'operator') return { role: 'operator', moves: { state: 'value' } };
  if (state === 'operator' && isKeyword(token, 'in')) return { role: 'operator', moves: { state: 'list' } };
  if (state === 'value' && isWordOrString(token)) return { role: valueRole, moves: { state: 'next' } };
  if (state === 'list' && token.kind === 'list-open') return { role: 'bracket', moves: { state: 'list-value' } };
  if (state === 'list-value' && isWordOrString(token)) return { role: valueRole, moves: { state: 'list-next' } };
  if (state !== 'list-value' && state !== 'list-next') return null;
  if (token.kind === 'comma') return { role: 'bracket', moves: { state: 'list-value' } };
  return token.kind === 'list-close' ? { role: 'bracket', moves: { state: 'next' } } : null;
}

/** Reads a token where a value goes that starts a relative date, or null when it doesn't. */
function readRelativeDate(tokens: readonly QueryToken[], index: number, { state, field }: Position): Reading | null {
  if ((state !== 'value' && state !== 'list-value') || !isWordOrString(tokens[index] as QueryToken)) return null;
  const relative = relativeFrom(tokens, index, field);
  if (!relative) return null;
  const after = state === 'value' ? 'next' : 'list-next';
  return { role: 'value', moves: { wordsLeft: relative.used - 1, ...(relative.partial ? { phraseStart: index } : { state: after }) } };
}

function readToken(tokens: readonly QueryToken[], index: number, position: Position): Reading {
  const token = tokens[index] as QueryToken;
  const { state, wordsLeft, open } = position;
  if (wordsLeft > 0) return { role: 'value', moves: { wordsLeft: wordsLeft - 1 } };
  if (state === 'by' || state === 'order-field' || state === 'direction' || state === 'end') return readOrder(token, state);
  return readRelativeDate(tokens, index, position) ?? readClause(token, state) ?? readTerm(token, tokens[index + 1], open);
}

/**
 * Reads tokens from the start, saying what each is and what can come after
 * the last: the colouring and the suggestions both go by it. A field is a
 * field when an operator, `in` or nothing yet follows it.
 */
export function walk(tokens: readonly QueryToken[]): Walk {
  let position: Position = { state: 'term', open: 0, wordsLeft: 0 };
  const roles = tokens.map((_, index) => {
    const { role, moves } = readToken(tokens, index, position);
    position = { ...position, ...moves };
    return role;
  });
  const { wordsLeft: _, ...reached } = position;
  return { roles, ...reached };
}
