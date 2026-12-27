import type { EmptiableField, QueryField, QueryOperator } from './language.ts';

export type QueryValue = string | number | boolean;

export type QueryNode =
  | { type: 'and' | 'or'; left: QueryNode; right: QueryNode }
  | { type: 'not'; node: QueryNode }
  | { type: 'text'; value: string }
  | {
      type: 'compare';
      field: QueryField;
      operator: Exclude<QueryOperator, 'in'>;
      value: QueryValue;
    }
  | { type: 'empty'; field: EmptiableField }
  | { type: 'in'; field: QueryField; values: QueryValue[] };
