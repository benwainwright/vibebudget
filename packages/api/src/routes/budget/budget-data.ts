import type { IsoDate } from '@budget/core';
import type { Access } from '#src/data/with-data.ts';

export const BUDGET_READS = ['budget.readBudgetInput', 'schedules.listRecurring', 'schedules.listRecurringMatches'] as const;

export type BudgetReads = Access<(typeof BUDGET_READS)[number]>;

export async function readBudgetData({ budget, schedules }: BudgetReads, today: IsoDate) {
  const [input, recurring, matches] = await Promise.all([
    budget.readBudgetInput(today),
    schedules.listRecurring(),
    schedules.listRecurringMatches(),
  ]);
  return { input, recurring, matches };
}
