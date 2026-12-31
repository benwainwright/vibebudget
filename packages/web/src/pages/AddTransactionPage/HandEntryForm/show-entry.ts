import {
  type Account,
  type BudgetMonth,
  type Dashboard,
  hasText,
  isCashSetAside,
  type Minor,
  getMonthOf,
  RECENT_COUNT,
  type Transaction,
} from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { spendCashInBudget } from '#src/budget/spend-cash-in-budget.ts';
import { spendInBudget } from '#src/budget/spend-in-budget.ts';
import { adjustBalance } from '#src/cache/lists.ts';
import { addTransaction } from '#src/cache/transaction-lists.ts';

const listPartsOf = ({ splits, categoryId, amount }: Transaction) => (splits.length > 0 ? splits : [{ categoryId, amount }]);

const setCashAside = (budget: BudgetMonth, amount: Minor): BudgetMonth => ({
  ...budget,
  cashSetAside: (budget.cashSetAside ?? 0) + amount,
});

const spend = ({ budget, entry, isCash }: { budget: BudgetMonth; entry: Transaction; isCash: boolean }) => {
  const spendOne = isCash ? spendCashInBudget : spendInBudget;
  let spent = isCash ? setCashAside(budget, entry.amount) : budget;
  for (const { categoryId, amount } of listPartsOf(entry)) {
    if (hasText(categoryId)) {
      spent = spendOne({ budget: spent, categoryId, amount });
    }
  }
  return spent;
};

export function showEntry(queryClient: QueryClient, entry: Transaction) {
  const from = queryClient.getQueryData<Account[]>(['accounts'])?.find((account) => account.id === entry.accountId);
  addTransaction(queryClient, entry);
  adjustBalance({ queryClient, accountId: entry.accountId, delta: entry.amount });
  if (from?.onBudget !== false) {
    const isCash = from !== undefined && isCashSetAside(from);
    queryClient.setQueryData<BudgetMonth>(['budget', getMonthOf(entry.date)], (budget) => budget && spend({ budget, entry, isCash }));
  }
  queryClient.setQueryData<Dashboard>(
    ['dashboard'],
    (dashboard) =>
      dashboard && {
        ...dashboard,
        recent: [entry, ...dashboard.recent].toSorted((first, second) => second.date.localeCompare(first.date)).slice(0, RECENT_COUNT),
      },
  );
}
