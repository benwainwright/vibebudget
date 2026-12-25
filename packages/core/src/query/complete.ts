import { LIST_WORD_END, lower, QUERY_KEYWORDS, tokenize, type QueryField, type QueryToken, type RuleSetField } from './language.ts';
import { parseQuery } from './parse.ts';
import { walk, type QueryRole, type QueryState } from './walk.ts';

export type { QueryRole } from './walk.ts';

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

/** What each state looks for, when that isn't what the state is called. */
const expectedIn = (state: QueryState): QueryCompletion['expect'] => (state === 'list-value' ? 'value' : state);

export function completeQuery(text: string, cursor: number): QueryCompletion {
  const { current, before, prefix, from, to } = atCursor(tokenize(text), cursor);
  const { state, field, open, phraseStart } = walk(before);
  // A word where an operator goes means the field was just text, so this is the next term.
  const expect = current !== undefined && state === 'operator' ? 'next' : expectedIn(state);
  // A relative date being typed is replaced as a whole.
  const start = phraseStart === undefined ? from : (before[phraseStart] as QueryToken).start;
  return {
    expect,
    field: expect === 'operator' || expect === 'value' ? field : undefined,
    ...(state === 'list-value' ? { inList: true } : {}),
    prefix: phraseStart === undefined ? prefix : lower(text.slice(start, cursor)),
    from: start,
    to,
    open,
  };
}

/** A value as it's written in a query: in quotes if it needs them. */
export const quoteValue = (value: string) =>
  value !== '' && !LIST_WORD_END.test(value) && !value.includes('[') && !QUERY_KEYWORDS.includes(lower(value) as never)
    ? value
    : `"${value.replaceAll(/["\\]/g, '\\$&')}"`;
