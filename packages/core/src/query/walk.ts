import { valueFor } from '#src/lookup.ts';
import type { TransactionSort } from '#src/types.ts';
import { fieldOf, isKeyword, lower, ORDER_FIELDS, QUERY_FIELDS, type Keyword, type QueryField, type QueryToken } from './language.ts';
import { LONGEST_RELATIVE_WORDS, readRelative, canStartRelative } from './relative.ts';

export type QueryRole = 'keyword' | 'field' | 'operator' | 'value' | 'text' | 'bracket' | 'error';

export type QueryState =
  'term' | 'next' | 'operator' | 'value' | 'list' | 'list-value' | 'list-next' | 'by' | 'order-field' | 'direction' | 'end';

type OrderState = 'by' | 'order-field' | 'direction' | 'end';

interface Position {
  state: QueryState;

  field?: QueryField | undefined;

  open: number;

  phraseStart?: number;

  wordsLeft: number;
}

export interface Walk extends Omit<Position, 'wordsLeft'> {
  roles: QueryRole[];
}

interface Reading {
  role: QueryRole;
  moves: Partial<Position>;
}

const isWordOrString = ({ kind }: QueryToken): boolean => kind === 'word' || kind === 'string';

export function relativeWordsFrom(tokens: readonly QueryToken[], index: number): string[] {
  const nearby = tokens.slice(index, index + LONGEST_RELATIVE_WORDS);
  const end = nearby.findIndex((token) => token.kind !== 'word');
  return (end === -1 ? nearby : nearby.slice(0, end)).map((token) => lower(token.value));
}

interface RelativeFromInput {
  tokens: readonly QueryToken[];
  index: number;
  field: QueryField | undefined;
}

function relativeFrom({ tokens, index, field }: RelativeFromInput): { used: number; partial: boolean } | null {
  if (field === undefined || !['date', 'month'].includes(valueFor(QUERY_FIELDS, field).kind)) {
    return null;
  }
  const words = relativeWordsFrom(tokens, index);
  const read = readRelative(words);
  if (read) {
    return { used: read.used, partial: false };
  }
  return index + words.length === tokens.length && canStartRelative(words) ? { used: words.length, partial: true } : null;
}

function isStartOfOrder(token: QueryToken, next: QueryToken | undefined): boolean {
  return isKeyword(token, 'order') && (next === undefined || isKeyword(next, 'by'));
}

function isField(token: QueryToken, next: QueryToken | undefined): boolean {
  return fieldOf(token) !== null && (next === undefined || next.kind === 'operator' || isKeyword(next, 'in'));
}

const isOneOf = (token: QueryToken, keywords: readonly Keyword[]): boolean => keywords.some((keyword) => isKeyword(token, keyword));

function readMark({ kind }: QueryToken, open: number): Reading | null {
  if (kind === 'open') {
    return { role: 'bracket', moves: { state: 'term', open: open + 1 } };
  }
  if (kind === 'close') {
    return { role: 'bracket', moves: { state: 'next', open: Math.max(0, open - 1) } };
  }
  return kind === 'operator' ? { role: 'operator', moves: { state: 'value', field: undefined } } : null;
}

function readKeyword(token: QueryToken, next: QueryToken | undefined): Reading | null {
  if (isStartOfOrder(token, next)) {
    return { role: 'keyword', moves: { state: 'by' } };
  }
  return isOneOf(token, ['and', 'or', 'not']) ? { role: 'keyword', moves: { state: 'term' } } : null;
}

function readWord(token: QueryToken, next: QueryToken | undefined): Reading {
  const field = isField(token, next) ? fieldOf(token) : null;
  if (field !== null) {
    return { role: 'field', moves: { state: 'operator', field } };
  }
  if (token.kind === 'unknown' || token.unterminated === true) {
    return { role: 'error', moves: { state: 'next' } };
  }
  return { role: isWordOrString(token) ? 'text' : 'bracket', moves: { state: 'next' } };
}

const readTerm = ({ token, next, open }: { token: QueryToken; next: QueryToken | undefined; open: number }): Reading =>
  readMark(token, open) ?? readKeyword(token, next) ?? readWord(token, next);

function readOrder(token: QueryToken, state: OrderState): Reading {
  if (state === 'by') {
    return { role: 'keyword', moves: { state: 'order-field' } };
  }
  if (state === 'order-field') {
    return { role: ORDER_FIELDS.includes(lower(token.value) as TransactionSort) ? 'field' : 'error', moves: { state: 'direction' } };
  }
  const isDirection = state === 'direction' && (isKeyword(token, 'asc') || isKeyword(token, 'desc'));
  return { role: isDirection ? 'keyword' : 'error', moves: { state: 'end' } };
}

const readOperator = ({ kind }: QueryToken): Reading => ({
  role: 'operator',
  moves: { state: kind === 'operator' ? 'value' : 'list' },
});

const readValue = (token: QueryToken, state: QueryState): Reading | null =>
  isWordOrString(token) ? { role: token.unterminated === true ? 'error' : 'value', moves: { state } } : null;

function readListMark({ kind }: QueryToken): Reading | null {
  if (kind === 'comma') {
    return { role: 'bracket', moves: { state: 'list-value' } };
  }
  return kind === 'list-close' ? { role: 'bracket', moves: { state: 'next' } } : null;
}

function readClause(token: QueryToken, state: Exclude<QueryState, OrderState>): Reading | null {
  switch (state) {
    case 'operator': {
      return readOperator(token);
    }
    case 'value': {
      return readValue(token, 'next');
    }
    case 'list': {
      return token.kind === 'list-open' ? { role: 'bracket', moves: { state: 'list-value' } } : null;
    }
    case 'list-value': {
      return readValue(token, 'list-next') ?? readListMark(token);
    }
    case 'list-next': {
      return readListMark(token);
    }
    case 'term':
    case 'next': {
      return null;
    }
  }
}

interface ReadRelativeDateInput {
  tokens: readonly QueryToken[];
  index: number;
  position: Position;
}

function readRelativeDate({ tokens, index, position: { state, field } }: ReadRelativeDateInput): Reading | null {
  if ((state !== 'value' && state !== 'list-value') || !isWordOrString(tokens.at(index) as QueryToken)) {
    return null;
  }
  const relative = relativeFrom({ tokens, index, field });
  if (!relative) {
    return null;
  }
  const after = state === 'value' ? 'next' : 'list-next';
  return { role: 'value', moves: { wordsLeft: relative.used - 1, ...(relative.partial ? { phraseStart: index } : { state: after }) } };
}

function readToken({ tokens, index, position }: { tokens: readonly QueryToken[]; index: number; position: Position }): Reading {
  const token = tokens.at(index) as QueryToken;
  const { state, wordsLeft, open } = position;
  if (wordsLeft > 0) {
    return { role: 'value', moves: { wordsLeft: wordsLeft - 1 } };
  }
  if (state === 'by' || state === 'order-field' || state === 'direction' || state === 'end') {
    return readOrder(token, state);
  }
  return readRelativeDate({ tokens, index, position }) ?? readClause(token, state) ?? readTerm({ token, next: tokens[index + 1], open });
}

export function walk(tokens: readonly QueryToken[]): Walk {
  let position: Position = { state: 'term', open: 0, wordsLeft: 0 };
  const roles = tokens.map((_item, index) => {
    const { role, moves } = readToken({ tokens, index, position });
    position = { ...position, ...moves };
    return role;
  });
  const { state, field, open, phraseStart } = position;
  return { roles, state, open, ...(field && { field }), ...(phraseStart !== undefined && { phraseStart }) };
}
