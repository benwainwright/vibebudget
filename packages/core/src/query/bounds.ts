import { addDays, type IsoDate } from '../month.ts';
import { isRelative } from './relative.ts';
import { parseQuery, withOrder, type QueryNode } from './parse.ts';

export interface DateBounds {
  from: IsoDate | null;
  to: IsoDate | null;
}

function required(node: QueryNode | null): QueryNode[] {
  if (node === null) return [];
  return node.type === 'and' ? [...required(node.left), ...required(node.right)] : [node];
}

const known = new Map<string, DateBounds>();

export function dateBounds(query: string): DateBounds {
  const cached = known.get(query);
  if (cached) return cached;
  const parsed = parseQuery(query);
  const bounds: DateBounds = { from: null, to: null };
  for (const node of parsed.ok ? required(parsed.query) : []) {
    if (node.type !== 'compare' || node.field !== 'date') continue;
    const date = node.value as string;
    if (isRelative(date)) continue;
    const later = (candidate: string) => (bounds.from = bounds.from === null || candidate > bounds.from ? candidate : bounds.from);
    const earlier = (candidate: string) => (bounds.to = bounds.to === null || candidate < bounds.to ? candidate : bounds.to);
    if (node.operator === '>=' || node.operator === '=') later(date);
    if (node.operator === '>') later(addDays(date, 1));
    if (node.operator === '<=' || node.operator === '=') earlier(date);
    if (node.operator === '<') earlier(addDays(date, -1));
  }
  known.set(query, bounds);
  return bounds;
}

export function boundedQuery(query: string, from: IsoDate | null, to: IsoDate | null): string {
  const clauses = [...(from ? [`date >= ${from}`] : []), ...(to ? [`date <= ${to}`] : [])];
  if (clauses.length === 0) return query;
  const wanted = withOrder(query, null);
  const parsed = parseQuery(wanted);
  const bracketed = !parsed.ok || parsed.query?.type === 'or' ? `(${wanted})` : wanted;
  return [...(wanted === '' ? [] : [bracketed]), ...clauses].join(' and ');
}
