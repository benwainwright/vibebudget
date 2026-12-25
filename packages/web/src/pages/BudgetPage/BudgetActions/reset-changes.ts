import type { Month } from '@budget/core';
import { client } from '../../../api/client.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { assignEach } from '../../../budget/assign-in-budget.ts';
import type { BudgetChange } from '../../../budget/useBudgetChange.ts';

export const assignedReset = (month: Month): BudgetChange<void> => ({
  save: () => unwrap(client.budget[':month'].reset.$post({ param: { month } })),
  show: (budget) => assignEach(budget, () => 0),
});

export const availableReset = (month: Month): BudgetChange<void> => ({
  save: () => unwrap(client.budget[':month']['reset-available'].$post({ param: { month } })),
  show: (budget) => assignEach(budget, (category) => category.assigned - category.available),
});
