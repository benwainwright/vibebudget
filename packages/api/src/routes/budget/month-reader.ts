import { computeBudget, monthOf, payPeriod, withScheduled, type IsoDate, type Month } from '@budget/core';
import type { Repository } from '#src/repository/repository.ts';
import { readBudgetData } from './budget-data.ts';

export async function monthReader({ repository, today }: { repository: Repository; today: IsoDate }) {
  const { input, recurring, matches } = await readBudgetData(repository, today);
  const period = payPeriod(recurring, today);
  return (month: Month) => {
    const budget = computeBudget({ input, month, current: monthOf(today) });
    return withScheduled({ budget, recurring, matches, today, period });
  };
}
