import type { Month } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { assignEach } from '#src/budget/assign-in-budget.ts';
import type { BudgetChange } from '#src/budget/useBudgetChange.ts';

export const assignedReset = (month: Month): BudgetChange<void> => ({
  save: () => unwrap(client.budget[':month'].reset.$post({ param: { month } })),
  show: (budget) => assignEach(budget, () => 0),
});

export const availableReset = (month: Month): BudgetChange<void> => ({
  save: () => unwrap(client.budget[':month']['reset-available'].$post({ param: { month } })),
  show: (budget) => assignEach(budget, (category) => category.assigned - category.available),
});
