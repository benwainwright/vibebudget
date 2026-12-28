import type { Assignment, Category, CategoryGroup, CategoryTarget, GivenUp, TargetSnooze, Transaction } from '#src/types.ts';

type BudgetEntry = Pick<Transaction, 'date' | 'amount' | 'categoryId'> & { count?: number };

export interface BudgetInput {
  groups: readonly CategoryGroup[];
  categories: readonly Category[];
  assignments: readonly Assignment[];
  targets: readonly CategoryTarget[];
  snoozes?: readonly TargetSnooze[];
  givenUp?: readonly GivenUp[];
  transactions: readonly BudgetEntry[];
  cash?: readonly BudgetEntry[];
}
