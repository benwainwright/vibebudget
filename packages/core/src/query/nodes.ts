import type { QueryField, QueryOperator } from './language.ts';

export type QueryValue = string | number | boolean;

export type QueryNode =
  | { type: 'and' | 'or'; left: QueryNode; right: QueryNode }
  | { type: 'not'; node: QueryNode }
  /** A word or string on its own: text to find in the payee or memo. */
  | { type: 'text'; value: string }
  | { type: 'compare'; field: QueryField; operator: Exclude<QueryOperator, 'in'>; value: QueryValue }
  | { type: 'in'; field: QueryField; values: QueryValue[] };
