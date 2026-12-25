import type { IsoDate } from '@budget/core';
import type { Repository } from '../../repository/index.ts';

/** What the budget is worked out from: money in and out, schedules, and what has paid them. */
export async function readBudgetData(repository: Repository, today: IsoDate) {
  const [input, recurring, matches] = await Promise.all([
    repository.budget.budgetInput(today),
    repository.schedules.listRecurring(),
    repository.schedules.recurringMatches(),
  ]);
  return { input, recurring, matches };
}
