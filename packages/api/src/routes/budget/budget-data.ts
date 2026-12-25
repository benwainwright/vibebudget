import type { IsoDate } from '@budget/core';
import type { Repository } from '../../repository/repository.ts';

export async function readBudgetData(repository: Repository, today: IsoDate) {
  const [input, recurring, matches] = await Promise.all([
    repository.budget.budgetInput(today),
    repository.schedules.listRecurring(),
    repository.schedules.recurringMatches(),
  ]);
  return { input, recurring, matches };
}
