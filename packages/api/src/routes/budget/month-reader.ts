import { computeBudget, getMonthOf, buildPaidDates, payPeriod, withScheduled, withSurplus, type IsoDate, type Month } from '@budget/core';
import type { Repository } from '#src/repository/repository.ts';
import { readBudgetData } from './budget-data.ts';

export async function createMonthReader({ repository, today }: { repository: Repository; today: IsoDate }) {
  const { input, recurring, matches } = await readBudgetData(repository, today);
  const period = payPeriod(recurring, today);
  const paid = buildPaidDates(matches);
  return (month: Month) => {
    const budget = computeBudget({ input, month, current: getMonthOf(today) });
    const scheduled = withScheduled({ budget, recurring, matches, today, period });
    return withSurplus(scheduled, { budget: input, schedules: recurring, paid, today });
  };
}
