import { requirePresent, isAnyOf } from '#src/lookup.ts';
import { LIST_WORD_END, toLowerCase, QUERY_KEYWORDS, tokenize, type QueryField, type QueryToken, type RuleSetField } from './language.ts';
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

    role: !parsed.ok && parsed.error.start === token.start && parsed.error.start < text.length ? 'error' : requirePresent(roles.at(index)),
  }));
}

export interface QueryCompletion {
  expect:
    | 'start'
    | 'term'
    | 'operator'
    | 'is'
    | 'is-not'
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
  field?: QueryField | RuleSetField;
  inList?: boolean;
  prefix: string;
  from: number;
  to: number;
  open: number;
}

function readTypedSoFar(current: QueryToken | undefined, cursor: number): string {
  if (current === undefined) {
    return '';
  }
  const length = cursor - current.start;
  return current.kind === 'string' ? current.value.slice(0, length - 1) : current.text.slice(0, length);
}

export function findAtCursor(tokens: readonly QueryToken[], cursor: number) {
  const current = tokens.find((token) => (token.kind === 'word' || token.kind === 'string') && token.start < cursor && cursor <= token.end);
  const before = tokens.filter((token) => token.end <= (current?.start ?? cursor));
  return { current, before, prefix: readTypedSoFar(current, cursor), from: current?.start ?? cursor, to: current?.end ?? cursor };
}

const findExpected = (state: QueryState): QueryCompletion['expect'] => (state === 'list-value' ? 'value' : state);

const WORD_OPERATORS = ['in', 'is'];

const isStartOfWordOperator = ({ kind }: QueryToken, prefix: string): boolean =>
  kind === 'word' && WORD_OPERATORS.some((operator) => operator.startsWith(toLowerCase(prefix)));

export function completeQuery(text: string, cursor: number): QueryCompletion {
  const { current, before, prefix, from, to } = findAtCursor(tokenize(text), cursor);
  const { state, field, open, phraseStart } = walk(before);

  const isPastOperator = current !== undefined && state === 'operator' && !isStartOfWordOperator(current, prefix);
  const expect = isPastOperator ? 'next' : findExpected(state);

  const start = phraseStart === undefined ? from : requirePresent(before.at(phraseStart)).start;
  return {
    expect,
    ...(field && ['operator', 'is', 'value'].includes(expect) && { field }),
    ...(state === 'list-value' && { inList: true }),
    prefix: phraseStart === undefined ? prefix : toLowerCase(text.slice(start, cursor)),
    from: start,
    to,
    open,
  };
}

const escapeSpecial = (special: string) => `\\${special}`;

export const quoteValue = (value: string) =>
  value === '' || LIST_WORD_END.test(value) || value.includes('[') || isAnyOf(QUERY_KEYWORDS, toLowerCase(value))
    ? `"${value.replaceAll(/["\\]/g, escapeSpecial)}"`
    : value;
