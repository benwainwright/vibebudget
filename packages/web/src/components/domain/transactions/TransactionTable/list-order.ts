import {
  type TransactionSort,
  type SortOrder,
  TRANSACTION_SORTS,
  parseQuery,
  valueFor,
  withOrder,
  isAnyOf,
} from '@budget/core';

export const FIRST_ORDER: Record<TransactionSort, SortOrder> = {
  date: 'desc',
  account: 'asc',
  payee: 'asc',
  category: 'asc',
  memo: 'asc',
  note: 'asc',
  amount: 'asc',
};

const isSort = (value: string | null): value is TransactionSort =>
  isAnyOf(TRANSACTION_SORTS, value);

const isOrder = (value: string | null): value is SortOrder => value === 'asc' || value === 'desc';

interface ListOrderInput {
  query: string;
  sortParam: string | null;
  orderParam: string | null;
}

export function listOrder({ query, sortParam, orderParam }: ListOrderInput): {
  sort: TransactionSort;
  order: SortOrder;
} {
  const parsed = parseQuery(query);
  const ordered = parsed.ok ? parsed.order : undefined;
  const sort = ordered?.field ?? (isSort(sortParam) ? sortParam : 'date');
  return {
    sort,
    order: ordered?.direction ?? (isOrder(orderParam) ? orderParam : valueFor(FIRST_ORDER, sort)),
  };
}

interface OrderedByInput {
  query: string;
  column: TransactionSort;
  current: { sort: TransactionSort; order: SortOrder };
}

export function orderedBy({ query, column, current }: OrderedByInput): string {
  const reversed = current.order === 'asc' ? 'desc' : 'asc';
  const direction = column === current.sort ? reversed : valueFor(FIRST_ORDER, column);
  return withOrder(
    query,
    column === 'date' && direction === 'desc' ? null : { field: column, direction },
  );
}
