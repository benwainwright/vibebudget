import type { Assignment, Category, CategoryGroup, CategoryTarget, TargetSnooze, Transaction } from '../types.ts';

export interface BudgetInput {
  groups: readonly CategoryGroup[];
  categories: readonly Category[];
  assignments: readonly Assignment[];
  /** Monthly targets, each lasting until a later one for the same category. */
  targets: readonly CategoryTarget[];
  /** The months targets are snoozed in. */
  snoozes?: readonly TargetSnooze[];
  /**
   * Transactions from on-budget accounts only. A row may stand for several
   * transactions in the same month and category, summed, with `count` saying how many.
   */
  transactions: readonly (Pick<Transaction, 'date' | 'amount' | 'categoryId'> & { count?: number })[];
}
