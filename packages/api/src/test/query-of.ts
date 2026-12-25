import { conditionsToQuery, type Condition } from '@budget/core';

export const queryOf = (conditions: unknown): string => conditionsToQuery(conditions as Condition[]);
