import { required } from '@budget/core';
import { THIS_BUDGET } from './sample-budget.ts';

const lineOf = (id: string) =>
  required(
    THIS_BUDGET.groups.flatMap((group) => group.categories).find((category) => category.id === id),
  );

export const FOOD = lineOf('food');
export const HOLIDAYS = lineOf('holidays');
