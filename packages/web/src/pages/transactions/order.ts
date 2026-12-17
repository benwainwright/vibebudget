import { parseQuery, TRANSACTION_SORTS, withOrder, type SortOrder, type TransactionSort } from '@budget/core';

/** The way a column sorts when you first choose it: dates newest first, everything else A to Z or smallest first. */
export const FIRST_ORDER: Record<TransactionSort, SortOrder> = {
  date: 'desc',
  account: 'asc',
  payee: 'asc',
  category: 'asc',
  amount: 'asc',
};

const isSort = (value: string | null): value is TransactionSort => TRANSACTION_SORTS.includes(value as TransactionSort);
const isOrder = (value: string | null): value is SortOrder => value === 'asc' || value === 'desc';

/** The list's order: the search's own `order by`, or else one from an older link's sort and order. */
export function listOrder(q: string, sortParam: string | null, orderParam: string | null): { sort: TransactionSort; order: SortOrder } {
  const parsed = parseQuery(q);
  const ordered = parsed.ok ? parsed.order : undefined;
  const sort = ordered?.field ?? (isSort(sortParam) ? sortParam : 'date');
  return { sort, order: ordered?.direction ?? (isOrder(orderParam) ? orderParam : FIRST_ORDER[sort]) };
}

/**
 * The search once a column's heading is pressed: ordered by that column, or
 * the other way if it already was. Newest first, the usual way, needs none.
 */
export function orderedBy(q: string, column: TransactionSort, current: { sort: TransactionSort; order: SortOrder }): string {
  const direction = column === current.sort ? (current.order === 'asc' ? 'desc' : 'asc') : FIRST_ORDER[column];
  return withOrder(q, column === 'date' && direction === 'desc' ? null : { field: column, direction });
}
