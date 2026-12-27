import { SEARCH_PARAMETER } from '#src/queries/transaction-filters.ts';
import { quoteValue } from '@budget/core';

export const searchLink = (query: string) =>
  `/transactions?${SEARCH_PARAMETER}=${encodeURIComponent(query)}`;

export const payeeLink = (payee: string) => `/settings/payees?payee=${encodeURIComponent(payee)}`;

export const clause = (field: string, value: string) => `${field} = ${quoteValue(value)}`;

export const categoryMonthLink = (category: string, month: string) =>
  searchLink(`${clause('category', category)} and month = ${month}`);
