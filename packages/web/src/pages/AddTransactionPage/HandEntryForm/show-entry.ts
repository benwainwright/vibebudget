import {
  hasText,
  monthOf,
  type BudgetMonth,
  type Dashboard,
  RECENT_COUNT,
  type Transaction,
} from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { spendInBudget } from '#src/budget/spend-in-budget.ts';
import { adjustBalance } from '#src/cache/lists.ts';
import { addTransaction } from '#src/cache/transaction-lists.ts';

const partsOf = ({ splits, categoryId, amount }: Transaction) =>
  splits.length > 0 ? splits : [{ categoryId, amount }];

const spend = (budget: BudgetMonth, entry: Transaction) => {
  let spent = budget;
  for (const { categoryId, amount } of partsOf(entry)) {
    if (hasText(categoryId)) {
      spent = spendInBudget({ budget: spent, categoryId, amount });
    }
  }
  return spent;
};

export function showEntry(queryClient: QueryClient, entry: Transaction) {
  addTransaction(queryClient, entry);
  adjustBalance({ queryClient, accountId: entry.accountId, delta: entry.amount });
  queryClient.setQueryData<BudgetMonth>(
    ['budget', monthOf(entry.date)],
    (budget) => budget && spend(budget, entry),
  );
  queryClient.setQueryData<Dashboard>(
    ['dashboard'],
    (dashboard) =>
      dashboard && {
        ...dashboard,
        recent: [entry, ...dashboard.recent]
          .toSorted((first, second) => second.date.localeCompare(first.date))
          .slice(0, RECENT_COUNT),
      },
  );
}
