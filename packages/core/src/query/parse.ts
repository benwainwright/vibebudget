import { isKeyword, tokenize, type QueryOrder, type QueryToken } from './language.ts';
import type { QueryNode } from './nodes.ts';
import { parsedOrError, type QueryError } from './parse-error.ts';
import { QueryParser } from './parser.ts';

export type { QueryError } from './parse-error.ts';
export type { QueryNode, QueryValue } from './nodes.ts';

export type ParsedQuery = { ok: true; query: QueryNode | null; order?: QueryOrder } | { ok: false; error: QueryError };

/** Reads a query. An empty one is fine, and matches everything. */
export const parseQuery = (text: string): ParsedQuery => parsedOrError(() => new QueryParser(text).readQuery());

/** A query with its `order by` put in place of any it had: what pressing a column's heading does. */
export function withOrder(text: string, order: QueryOrder | null): string {
  const tokens = tokenize(text);
  const index = tokens.findIndex((token, at) => isKeyword(token, 'order') && isKeyword(tokens[at + 1], 'by'));
  const query = (index === -1 ? text : text.slice(0, (tokens[index] as QueryToken).start)).trim();
  if (order === null) return query;
  return `${query} order by ${order.field} ${order.direction}`.trim();
}
