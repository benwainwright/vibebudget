import type { Minor } from '../money.ts';
import type { IsoDate } from '../month.ts';
import type { TransactionSort } from '../types.ts';
import {
  fieldOf,
  isKeyword,
  lower,
  operatorsFor,
  ORDER_FIELDS,
  QUERY_FIELDS,
  tokenize,
  type QueryField,
  type QueryOperator,
  type QueryOrder,
  type QueryToken,
} from './language.ts';
import { readRelative } from './relative.ts';

export type QueryValue = string | number | boolean;

export type QueryNode =
  | { type: 'and' | 'or'; left: QueryNode; right: QueryNode }
  | { type: 'not'; node: QueryNode }
  /** A word or string on its own: text to find in the payee or memo. */
  | { type: 'text'; value: string }
  | { type: 'compare'; field: QueryField; operator: Exclude<QueryOperator, 'in'>; value: QueryValue }
  | { type: 'in'; field: QueryField; values: QueryValue[] };

export interface QueryError {
  message: string;
  start: number;
  end: number;
}

export type ParsedQuery = { ok: true; query: QueryNode | null; order?: QueryOrder } | { ok: false; error: QueryError };

export class ParseError extends Error {
  constructor(
    message: string,
    readonly start: number,
    readonly end: number,
  ) {
    super(message);
  }
}

/** Pounds and pence, written 12, 12.5 or £1,234.56, as minor units. */
function money(text: string): Minor | null {
  const match = /^£?(\d[\d,]*)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  return Number((match[1] as string).replaceAll(',', '')) * 100 + Number((match[2] ?? '0').padEnd(2, '0'));
}

function isDate(text: string): text is IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/** What a clause compares against, checked against the field's kind. */
function compareValue(field: QueryField, token: QueryToken): QueryValue {
  const fail = (message: string): never => {
    throw new ParseError(message, token.start, token.end);
  };
  const { value } = token;
  switch (QUERY_FIELDS[field].kind) {
    case 'money':
      return money(value) ?? fail(`Expected an amount for ${field}, like 12.50`);
    case 'date':
      return isDate(value) ? value : fail(`Expected a date for ${field}, like 2026-12-31 or last month`);
    case 'month':
      return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : fail(`Expected a month for ${field}, like 2026-12 or last month`);
    case 'day': {
      const day = /^\d{1,2}$/.test(value) ? Number(value) : 0;
      return day >= 1 && day <= 31 ? day : fail('Expected a day of the month, 1 to 31');
    }
    case 'direction':
      return ['in', 'out'].includes(lower(value)) ? lower(value) : fail('Expected in or out');
    case 'flag':
      return (
        ['yes', 'true'].includes(lower(value)) || (['no', 'false'].includes(lower(value)) ? false : fail(`Expected yes or no for ${field}`))
      );
    case 'text':
      return value;
  }
}

/** Reads a query. An empty one is fine, and matches everything. */
export function parseQuery(text: string): ParsedQuery {
  const tokens = tokenize(text);
  let at = 0;
  const peek = () => tokens[at];
  const end = text.length;
  const fail = (message: string, token = peek()): never => {
    throw new ParseError(message, token?.start ?? end, token?.end ?? end);
  };
  const orderNext = () => isKeyword(tokens[at], 'order') && isKeyword(tokens[at + 1], 'by');
  // Whether the next token can start a term, for `and` taken as read.
  const startsTerm = (token: QueryToken | undefined) =>
    token !== undefined &&
    !orderNext() &&
    (token.kind === 'open' || token.kind === 'string' || (token.kind === 'word' && !isKeyword(token, 'or')));
  // A date or month can be relative, such as `last 3 months`: a few words, or a string.
  const relativeAt = (field: QueryField, value: QueryToken): string | null => {
    const { kind } = QUERY_FIELDS[field];
    if (kind !== 'date' && kind !== 'month') return null;
    if (value.kind === 'string') {
      const words = lower(value.value).trim().split(/\s+/);
      const read = readRelative(words);
      if (read?.used !== words.length) return null;
      at++;
      return read.phrase;
    }
    const words: string[] = [];
    for (let next = at; tokens[next]?.kind === 'word' && words.length < 3; next++) words.push(lower((tokens[next] as QueryToken).value));
    const read = readRelative(words);
    if (!read) return null;
    at += read.used;
    return read.phrase;
  };
  const valueToken = (field: QueryField, after: string) => {
    const value = peek();
    if (value?.kind !== 'word' && value?.kind !== 'string') return fail(`Expected a value for ${field} after ${after}`, value);
    if (value.unterminated) fail('Expected a closing "', value);
    const relative = relativeAt(field, value);
    if (relative) return relative;
    at++;
    return compareValue(field, value);
  };

  const orExpression = (): QueryNode => {
    let node = andExpression();
    while (isKeyword(peek(), 'or')) {
      at++;
      node = { type: 'or', left: node, right: andExpression() };
    }
    return node;
  };
  const andExpression = (): QueryNode => {
    let node = notExpression();
    for (;;) {
      if (isKeyword(peek(), 'and')) at++;
      else if (!startsTerm(peek())) return node;
      node = { type: 'and', left: node, right: notExpression() };
    }
  };
  const notExpression = (): QueryNode => {
    if (!isKeyword(peek(), 'not')) return primary();
    at++;
    return { type: 'not', node: notExpression() };
  };
  const list = (field: QueryField): QueryNode => {
    if (peek()?.kind !== 'list-open') fail('Expected [ to start the list');
    at++;
    const values: QueryValue[] = [];
    for (;;) {
      values.push(valueToken(field, values.length === 0 ? '[' : ','));
      const next = peek();
      at++;
      if (next?.kind === 'list-close') return { type: 'in', field, values };
      if (next?.kind !== 'comma') fail('Expected , or ] in the list', next);
    }
  };
  const primary = (): QueryNode => {
    const token = peek();
    if (token === undefined) return fail('Expected something to search for');
    if (token.kind === 'open') {
      at++;
      const node = orExpression();
      if (peek()?.kind !== 'close') fail('Expected )');
      at++;
      return node;
    }
    if (token.kind === 'string') {
      if (token.unterminated) fail('Expected a closing "', token);
      at++;
      return { type: 'text', value: token.value };
    }
    if (token.kind === 'word' && !isKeyword(token, 'and') && !isKeyword(token, 'or')) {
      at++;
      const field = fieldOf(token);
      const operator = peek();
      if (field !== null && isKeyword(operator, 'in')) {
        if (!operatorsFor(field).includes('in')) fail(`${field} can’t use in`, operator);
        at++;
        return list(field);
      }
      if (field === null || operator?.kind !== 'operator') return { type: 'text', value: token.value };
      at++;
      const symbol = operator.text as Exclude<QueryOperator, 'in'>;
      if (!operatorsFor(field).includes(symbol)) fail(`${field} can’t use ${symbol}`, operator);
      return { type: 'compare', field, operator: symbol, value: valueToken(field, symbol) };
    }
    if (token.kind === 'operator') return fail(`Expected a field before ${token.text}`);
    return fail(`Didn’t expect ${token.text}`);
  };
  const order = (): QueryOrder => {
    at += 2;
    const field = peek();
    if (!ORDER_FIELDS.includes(lower(field?.value ?? '') as TransactionSort) || field?.kind !== 'word') {
      fail(`Expected ${ORDER_FIELDS.join(', ')} to order by`, field);
    }
    at++;
    const direction = peek();
    if (isKeyword(direction, 'asc') || isKeyword(direction, 'desc')) at++;
    return {
      field: lower((field as QueryToken).value) as TransactionSort,
      direction: isKeyword(direction, 'desc') ? 'desc' : 'asc',
    };
  };

  try {
    const query = tokens.length === 0 || orderNext() ? null : orExpression();
    const ordered = orderNext() ? order() : undefined;
    if (at < tokens.length) fail(peek()?.kind === 'close' ? 'Didn’t expect ) without its (' : `Didn’t expect ${peek()?.text}`);
    return { ok: true, query, ...(ordered ? { order: ordered } : {}) };
  } catch (error) {
    const { message, start, end: stop } = error as ParseError;
    return { ok: false, error: { message, start, end: stop } };
  }
}

/** A query with its `order by` put in place of any it had: what pressing a column's heading does. */
export function withOrder(text: string, order: QueryOrder | null): string {
  const tokens = tokenize(text);
  const index = tokens.findIndex((token, at) => isKeyword(token, 'order') && isKeyword(tokens[at + 1], 'by'));
  const query = (index === -1 ? text : text.slice(0, (tokens[index] as QueryToken).start)).trim();
  if (order === null) return query;
  return `${query} order by ${order.field} ${order.direction}`.trim();
}
