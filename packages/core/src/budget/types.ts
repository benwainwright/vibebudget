import type { Assignment, Category, CategoryGroup, CategoryTarget, TargetSnooze, Transaction } from '#src/types.ts';

export interface BudgetInput {
  groups: readonly CategoryGroup[];
  categories: readonly Category[];
  assignments: readonly Assignment[];

  targets: readonly CategoryTarget[];

  snoozes?: readonly TargetSnooze[];

  transactions: readonly (Pick<Transaction, 'date' | 'amount' | 'categoryId'> & { count?: number })[];
}
