import type { IsoDate } from '../month.ts';
import { isRelative } from './relative.ts';
import { parseQuery, withOrder, type QueryNode } from './parse.ts';

export interface DateBounds {
  /** The first date it can match, or null for no limit. */
  from: IsoDate | null;
  /** The last date it can match, or null for no limit. */
  to: IsoDate | null;
}

const shift = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/** The clauses every match must meet: those joined with `and` at the top. */
function required(node: QueryNode | null): QueryNode[] {
  if (node === null) return [];
  return node.type === 'and' ? [...required(node.left), ...required(node.right)] : [node];
}

const known = new Map<string, DateBounds>();

/**
 * The dates a query limits matches to with `date` clauses that every match
 * must meet, such as `payee ~ gym and date >= 2026-01-01 and date <= 2026-06-30`.
 * Limits inside `or` or `not` aren't counted, as they don't hold for every match.
 */
export function dateBounds(query: string): DateBounds {
  const cached = known.get(query);
  if (cached) return cached;
  const parsed = parseQuery(query);
  const bounds: DateBounds = { from: null, to: null };
  for (const node of parsed.ok ? required(parsed.query) : []) {
    if (node.type !== 'compare' || node.field !== 'date') continue;
    const date = node.value as string;
    // A relative date moves on each day, so it isn't a fixed start or end.
    if (isRelative(date)) continue;
    const later = (candidate: string) => (bounds.from = bounds.from === null || candidate > bounds.from ? candidate : bounds.from);
    const earlier = (candidate: string) => (bounds.to = bounds.to === null || candidate < bounds.to ? candidate : bounds.to);
    if (node.operator === '>=' || node.operator === '=') later(date);
    if (node.operator === '>') later(shift(date, 1));
    if (node.operator === '<=' || node.operator === '=') earlier(date);
    if (node.operator === '<') earlier(shift(date, -1));
  }
  known.set(query, bounds);
  return bounds;
}

/** A query limited to dates from `from` and up to `to`, each left open when null. */
export function boundedQuery(query: string, from: IsoDate | null, to: IsoDate | null): string {
  const clauses = [...(from ? [`date >= ${from}`] : []), ...(to ? [`date <= ${to}`] : [])];
  if (clauses.length === 0) return query;
  // Dates can't follow an `order by`, which says nothing about what matches.
  const wanted = withOrder(query, null);
  const parsed = parseQuery(wanted);
  // `or` binds looser than `and`, so a query with one at the top keeps it in brackets.
  const bracketed = !parsed.ok || parsed.query?.type === 'or' ? `(${wanted})` : wanted;
  return [...(wanted === '' ? [] : [bracketed]), ...clauses].join(' and ');
}
