import type { TransactionSort, SortOrder } from '@budget/core';

export const TRANSACTION_PAGE_SIZE = 100;

export interface TransactionFilters {
  accountId?: string | undefined;
  q?: string;
  sort?: TransactionSort;
  order?: SortOrder;
}

export const isNewestFirst = ({ sort = 'date', order = 'desc' }: TransactionFilters) => sort === 'date' && order === 'desc';

export const sortParameters = (filters: TransactionFilters) =>
  isNewestFirst(filters) ? {} : { sort: filters.sort ?? 'date', order: filters.order ?? 'desc' };

export const normalise = (filters: TransactionFilters): TransactionFilters => {
  const { accountId, q: query } = filters;
  return {
    ...(accountId && { accountId }),
    ...(query && { q: query }),
    ...sortParameters(filters),
  };
};
