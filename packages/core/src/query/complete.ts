import type { TransactionSort } from '../types.ts';
import {
  fieldOf,
  isKeyword,
  LIST_WORD_END,
  lower,
  ORDER_FIELDS,
  QUERY_FIELDS,
  QUERY_KEYWORDS,
  tokenize,
  type QueryField,
  type QueryToken,
  type RuleSetField,
} from './language.ts';
import { parseQuery } from './parse.ts';
import { readRelative, startsRelative } from './relative.ts';

/** How each token reads, for colouring a query as you type it. */
export type QueryRole = 'keyword' | 'field' | 'operator' | 'value' | 'text' | 'bracket' | 'error';

/** What can come next, as a query is read from the start. */
type QueryState = 'term' | 'next' | 'operator' | 'value' | 'list' | 'list-value' | 'list-next' | 'by' | 'order-field' | 'direction' | 'end';

interface Walk {
  roles: QueryRole[];
  state: QueryState;
  field?: QueryField;
  open: number;
  /** Where a relative date that isn't finished yet starts, such as `last 3`. */
  phraseStart?: number;
}

/**
 * Reads tokens from the start, saying what each is and what can come after
 * the last: the colouring and the suggestions both go by it. A field is a
 * field when an operator, `in` or nothing yet follows it.
 */
function walk(tokens: readonly QueryToken[]): Walk {
  const roles: QueryRole[] = [];
  let state: QueryState = 'term';
  let field: QueryField | undefined;
  let open = 0;
  let phraseStart: number | undefined;
  // Words still to come of a relative date, such as `months` of `last 3 months`.
  let skip = 0;
  // A date or month's relative value, such as `last week`, and whether it's still being typed.
  const relativeFrom = (index: number): { used: number; partial: boolean } | null => {
    if (field === undefined || !['date', 'month'].includes(QUERY_FIELDS[field].kind)) return null;
    const words: string[] = [];
    for (let next = index; tokens[next]?.kind === 'word' && words.length < 3; next++) words.push(lower((tokens[next] as QueryToken).value));
    const read = readRelative(words);
    if (read) return { used: read.used, partial: false };
    return index + words.length === tokens.length && startsRelative(words) ? { used: words.length, partial: true } : null;
  };
  // A token where a term or what follows one goes.
  const term = (token: QueryToken, next: QueryToken | undefined): QueryRole => {
    if (token.kind === 'open') {
      open++;
      state = 'term';
      return 'bracket';
    }
    if (token.kind === 'close') {
      open = Math.max(0, open - 1);
      state = 'next';
      return 'bracket';
    }
    if (token.kind === 'operator') {
      state = 'value';
      field = undefined;
      return 'operator';
    }
    if (token.kind === 'word' && isKeyword(token, 'order') && (next === undefined || isKeyword(next, 'by'))) {
      state = 'by';
      return 'keyword';
    }
    if (isKeyword(token, 'and') || isKeyword(token, 'or') || isKeyword(token, 'not')) {
      state = 'term';
      return 'keyword';
    }
    if (fieldOf(token) && (next === undefined || next.kind === 'operator' || isKeyword(next, 'in'))) {
      state = 'operator';
      field = fieldOf(token) as QueryField;
      return 'field';
    }
    state = 'next';
    return token.kind === 'unknown' || token.unterminated ? 'error' : token.kind === 'word' || token.kind === 'string' ? 'text' : 'bracket';
  };
  tokens.forEach((token, index) => {
    const next = tokens[index + 1];
    let role: QueryRole;
    const isValue = token.kind === 'word' || token.kind === 'string';
    const relative = (state === 'value' || state === 'list-value') && isValue ? relativeFrom(index) : null;
    if (skip > 0) {
      skip--;
      role = 'value';
    } else if (relative) {
      role = 'value';
      skip = relative.used - 1;
      if (relative.partial) phraseStart = index;
      else state = state === 'value' ? 'next' : 'list-next';
    } else if (state === 'operator' && (token.kind === 'operator' || isKeyword(token, 'in'))) {
      role = 'operator';
      state = token.kind === 'operator' ? 'value' : 'list';
    } else if (state === 'value' && isValue) {
      role = token.unterminated ? 'error' : 'value';
      state = 'next';
    } else if (state === 'list' && token.kind === 'list-open') {
      role = 'bracket';
      state = 'list-value';
    } else if (state === 'list-value' && isValue) {
      role = token.unterminated ? 'error' : 'value';
      state = 'list-next';
    } else if ((state === 'list-value' || state === 'list-next') && (token.kind === 'comma' || token.kind === 'list-close')) {
      role = 'bracket';
      state = token.kind === 'comma' ? 'list-value' : 'next';
    } else if (state === 'by') {
      // Only ever `by`: `order` is a keyword only before it.
      role = 'keyword';
      state = 'order-field';
    } else if (state === 'order-field') {
      role = ORDER_FIELDS.includes(lower(token.value) as TransactionSort) ? 'field' : 'error';
      state = 'direction';
    } else if (state === 'direction' || state === 'end') {
      role = state === 'direction' && (isKeyword(token, 'asc') || isKeyword(token, 'desc')) ? 'keyword' : 'error';
      state = 'end';
    } else role = term(token, next);
    roles.push(role);
  });
  return { roles, state, field, open, ...(phraseStart === undefined ? {} : { phraseStart }) };
}

export function highlightQuery(text: string, offset = 0): { start: number; end: number; role: QueryRole }[] {
  const tokens = tokenize(text);
  const parsed = parseQuery(text);
  const { roles } = walk(tokens);
  return tokens.map((token, index) => ({
    start: token.start + offset,
    end: token.end + offset,
    // The token the error points at, unless it's past the end.
    role: !parsed.ok && parsed.error.start === token.start && parsed.error.start < text.length ? 'error' : (roles[index] as QueryRole),
  }));
}

/** What can go where the cursor is, for suggestions. */
export interface QueryCompletion {
  /**
   * In a query: a field, NOT or a bracket (term); an operator; a value; `[`
   * after `in` (list); a comma or `]` in a list (list-next); a keyword to
   * carry on (next); `by`, a field to order by, or `asc` or `desc`. In a
   * rule: `set`, a field to set (assign), `=`, its value (assigned), or
   * `and` or `where` (assign-next). Nothing (end) after it all.
   */
  expect:
    | 'term'
    | 'operator'
    | 'value'
    | 'list'
    | 'list-next'
    | 'next'
    | 'by'
    | 'order-field'
    | 'direction'
    | 'end'
    | 'set'
    | 'assign'
    | 'equals'
    | 'assigned'
    | 'assign-next';
  /** The field an operator or value is for. */
  field?: QueryField | RuleSetField;
  /** A value goes in a list. */
  inList?: boolean;
  /** What's typed so far of the word at the cursor, without quotes. */
  prefix: string;
  /** The part of the text a suggestion replaces. */
  from: number;
  to: number;
  /** Brackets open at the cursor. */
  open: number;
}

/** The word or string being typed, if the cursor is in or just after one, and the tokens before it. */
export function atCursor(tokens: readonly QueryToken[], cursor: number) {
  const current = tokens.find((token) => (token.kind === 'word' || token.kind === 'string') && token.start < cursor && cursor <= token.end);
  const before = tokens.filter((token) => token.end <= (current?.start ?? cursor));
  const prefix =
    current === undefined
      ? ''
      : current.kind === 'string'
        ? current.value.slice(0, cursor - current.start - 1)
        : current.text.slice(0, cursor - current.start);
  return { current, before, prefix, from: current?.start ?? cursor, to: current?.end ?? cursor };
}

export function completeQuery(text: string, cursor: number): QueryCompletion {
  const { current, before, prefix: typed, from: start, to } = atCursor(tokenize(text), cursor);
  const { state, field, open, phraseStart } = walk(before);
  // A relative date being typed is replaced as a whole.
  const from = phraseStart === undefined ? start : (before[phraseStart] as QueryToken).start;
  const prefix = phraseStart === undefined ? typed : lower(text.slice(from, cursor));
  const EXPECT: Record<QueryState, QueryCompletion['expect']> = {
    term: 'term',
    next: 'next',
    operator: 'operator',
    value: 'value',
    list: 'list',
    'list-value': 'value',
    'list-next': 'list-next',
    by: 'by',
    'order-field': 'order-field',
    direction: 'direction',
    end: 'end',
  };
  let expect = EXPECT[state];
  // A word where an operator goes means the field was just text, so this is the next term.
  if (current !== undefined && expect === 'operator') expect = 'next';
  return {
    expect,
    field: expect === 'operator' || expect === 'value' ? field : undefined,
    ...(state === 'list-value' ? { inList: true } : {}),
    prefix,
    from,
    to,
    open,
  };
}

/** A value as it's written in a query: in quotes if it needs them. */
export const quoteValue = (value: string) =>
  value !== '' && !LIST_WORD_END.test(value) && !value.includes('[') && !QUERY_KEYWORDS.includes(lower(value) as never)
    ? value
    : `"${value.replaceAll(/["\\]/g, '\\$&')}"`;
