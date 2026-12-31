import { type Condition, convertConditionsToQuery } from '@budget/core';

export const queryOf = (conditions: unknown): string => convertConditionsToQuery(conditions as Condition[], (id) => id);
