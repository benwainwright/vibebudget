import { hasText } from '#src/text.ts';
import { inTextOrder } from '#src/collections.ts';
import { valueFor } from '#src/lookup.ts';
import { addDays, type IsoDate } from '#src/month.ts';
import { isRelative } from './relative.ts';
import type { QueryOperator } from './language.ts';
import { parseQuery, withOrder, type QueryNode } from './parse.ts';

export interface DateBounds {
  from: IsoDate | null;
  to: IsoDate | null;
}

function required(node: QueryNode | null): QueryNode[] {
  if (node === null) {
    return [];
  }
  return node.type === 'and' ? [...required(node.left), ...required(node.right)] : [node];
}

const UNBOUNDED: DateBounds = { from: null, to: null };

const unbounded = (): DateBounds => UNBOUNDED;

const BOUNDS_BY_OPERATOR: Record<QueryOperator, (date: IsoDate) => DateBounds> = {
  '=': (date) => ({ from: date, to: date }),
  '>=': (date) => ({ from: date, to: null }),
  '>': (date) => ({ from: addDays(date, 1), to: null }),
  '<=': (date) => ({ from: null, to: date }),
  '<': (date) => ({ from: null, to: addDays(date, -1) }),
  '!=': unbounded,
  '~': unbounded,
  '!~': unbounded,
  '^': unbounded,
  '~~': unbounded,
  in: unbounded,
};

function boundsOf(node: QueryNode): DateBounds {
  if (node.type !== 'compare' || node.field !== 'date') {
    return UNBOUNDED;
  }
  const date = String(node.value);
  return isRelative(date) ? UNBOUNDED : valueFor(BOUNDS_BY_OPERATOR, node.operator)(date);
}

const known = new Map<string, DateBounds>();

export function dateBounds(query: string): DateBounds {
  const cached = known.get(query);
  if (cached) {
    return cached;
  }
  const parsed = parseQuery(query);
  const clauses = parsed.ok ? required(parsed.query).map((node) => boundsOf(node)) : [];
  const bounds = {
    from:
      clauses
        .flatMap(({ from }) => from ?? [])
        .toSorted(inTextOrder)
        .at(-1) ?? null,
    to: clauses.flatMap(({ to }) => to ?? []).toSorted(inTextOrder)[0] ?? null,
  };
  known.set(query, bounds);
  return bounds;
}

export function boundedQuery({
  query,
  from,
  to,
}: {
  query: string;
  from: IsoDate | null;
  to: IsoDate | null;
}): string {
  const clauses = [
    ...(hasText(from) ? [`date >= ${from}`] : []),
    ...(hasText(to) ? [`date <= ${to}`] : []),
  ];
  if (clauses.length === 0) {
    return query;
  }

  const wanted = withOrder(query, null);
  const parsed = parseQuery(wanted);

  const bracketed = !parsed.ok || parsed.query?.type === 'or' ? `(${wanted})` : wanted;
  return [...(wanted === '' ? [] : [bracketed]), ...clauses].join(' and ');
}
