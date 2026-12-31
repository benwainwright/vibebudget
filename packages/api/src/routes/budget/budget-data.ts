import type { IsoDate } from '@budget/core';
import type { Repository } from '#src/repository/repository.ts';

export async function readBudgetData(repository: Repository, today: IsoDate) {
  const [input, recurring, matches] = await Promise.all([
    repository.budget.readBudgetInput(today),
    repository.schedules.listRecurring(),
    repository.schedules.listRecurringMatches(),
  ]);
  return { input, recurring, matches };
}
