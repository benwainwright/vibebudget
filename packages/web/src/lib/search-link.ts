import { SEARCH_PARAMETER } from '#src/queries/transaction-filters.ts';
import { quoteValue } from '@budget/core';

export const searchLink = (query: string) => `/transactions?${SEARCH_PARAMETER}=${encodeURIComponent(query)}`;

export const getPayeeLink = (payee: string) => `/settings/payees?payee=${encodeURIComponent(payee)}`;

export const getClause = (field: string, value: string) => `${field} = ${quoteValue(value)}`;

export const getCategoryMonthLink = (category: string, month: string) =>
  searchLink(`${getClause('category', category)} and month = ${month}`);
