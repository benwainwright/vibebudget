import { type Condition, conditionsToQuery } from '@budget/core';

export const queryOf = (conditions: unknown): string =>
  conditionsToQuery(conditions as Condition[], (id) => id);
