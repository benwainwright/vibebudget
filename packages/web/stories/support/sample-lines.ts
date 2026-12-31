import { requirePresent } from '@budget/core';
import { THIS_BUDGET } from './sample-budget.ts';

const buildLineOf = (id: string) =>
  requirePresent(THIS_BUDGET.groups.flatMap((group) => group.categories).find((category) => category.id === id));

export const FOOD = buildLineOf('food');
export const HOLIDAYS = buildLineOf('holidays');
