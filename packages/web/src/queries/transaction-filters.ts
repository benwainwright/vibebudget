import { hasText, propertyOf, type TransactionSort, type SortOrder } from '@budget/core';

export const TRANSACTION_PAGE_SIZE = 100;

export const SEARCH_PARAMETER = 'q';

export interface TransactionFilters {
  accountId?: string | undefined;
  query?: string;
  sort?: TransactionSort;
  order?: SortOrder;
}

export const isNewestFirst = ({ sort = 'date', order = 'desc' }: TransactionFilters) =>
  sort === 'date' && order === 'desc';

export const sortParameters = (filters: TransactionFilters) =>
  isNewestFirst(filters) ? {} : { sort: filters.sort ?? 'date', order: filters.order ?? 'desc' };

export const normalise = (filters: TransactionFilters): TransactionFilters => {
  return {
    ...(hasText(filters.accountId) && { accountId: filters.accountId }),
    ...(hasText(filters.query) && { query: filters.query }),
    ...sortParameters(filters),
  };
};

export const isSearch = (queryKey: readonly unknown[]) =>
  propertyOf(queryKey[2], 'query') !== undefined;
