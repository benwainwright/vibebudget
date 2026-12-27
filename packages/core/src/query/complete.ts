import { required, isAnyOf } from '#src/lookup.ts';
import {
  LIST_WORD_END,
  lower,
  QUERY_KEYWORDS,
  tokenize,
  type QueryField,
  type QueryToken,
  type RuleSetField,
} from './language.ts';
import { parseQuery } from './parse.ts';
import { walk, type QueryRole, type QueryState } from './walk.ts';

export type { QueryRole } from './walk.ts';

export function highlightQuery(
  text: string,
  offset = 0,
): { start: number; end: number; role: QueryRole }[] {
  const tokens = tokenize(text);
  const parsed = parseQuery(text);
  const { roles } = walk(tokens);
  return tokens.map((token, index) => ({
    start: token.start + offset,
    end: token.end + offset,

    role:
      !parsed.ok && parsed.error.start === token.start && parsed.error.start < text.length
        ? 'error'
        : required(roles.at(index)),
  }));
}

export interface QueryCompletion {
  expect:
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

function typedSoFar(current: QueryToken | undefined, cursor: number): string {
  if (current === undefined) {
    return '';
  }
  const length = cursor - current.start;
  return current.kind === 'string'
    ? current.value.slice(0, length - 1)
    : current.text.slice(0, length);
}

export function atCursor(tokens: readonly QueryToken[], cursor: number) {
  const current = tokens.find(
    (token) =>
      (token.kind === 'word' || token.kind === 'string') &&
      token.start < cursor &&
      cursor <= token.end,
  );
  const before = tokens.filter((token) => token.end <= (current?.start ?? cursor));
  return {
    current,
    before,
    prefix: typedSoFar(current, cursor),
    from: current?.start ?? cursor,
    to: current?.end ?? cursor,
  };
}

const expectedIn = (state: QueryState): QueryCompletion['expect'] =>
  state === 'list-value' ? 'value' : state;

const WORD_OPERATORS = ['in', 'is'];

const isStartOfWordOperator = ({ kind }: QueryToken, prefix: string): boolean =>
  kind === 'word' && WORD_OPERATORS.some((operator) => operator.startsWith(lower(prefix)));

export function completeQuery(text: string, cursor: number): QueryCompletion {
  const { current, before, prefix, from, to } = atCursor(tokenize(text), cursor);
  const { state, field, open, phraseStart } = walk(before);

  const isPastOperator =
    current !== undefined && state === 'operator' && !isStartOfWordOperator(current, prefix);
  const expect = isPastOperator ? 'next' : expectedIn(state);

  const start = phraseStart === undefined ? from : required(before.at(phraseStart)).start;
  return {
    expect,
    ...(field && ['operator', 'is', 'value'].includes(expect) && { field }),
    ...(state === 'list-value' && { inList: true }),
    prefix: phraseStart === undefined ? prefix : lower(text.slice(start, cursor)),
    from: start,
    to,
    open,
  };
}

export const quoteValue = (value: string) =>
  value === '' ||
  LIST_WORD_END.test(value) ||
  value.includes('[') ||
  isAnyOf(QUERY_KEYWORDS, lower(value))
    ? `"${value.replaceAll(/["\\]/g, '\\$&')}"`
    : value;
