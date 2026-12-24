import { quoteValue } from '@budget/core';

/** The transactions page searching for a query, across every account. */
export const searchLink = (query: string) => `/transactions?q=${encodeURIComponent(query)}`;

/** The payees page, showing one payee, ready to be tagged. */
export const payeeLink = (payee: string) => `/settings/payees?payee=${encodeURIComponent(payee)}`;

/** The search for a field's value, quoted if it needs it. */
export const clause = (field: string, value: string) => `${field} = ${quoteValue(value)}`;

/** The search for a category's transactions in a month. */
export const categoryMonthLink = (category: string, month: string) => searchLink(`${clause('category', category)} and month = ${month}`);
