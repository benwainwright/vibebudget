import type { BudgetMonth, TargetRule } from '@budget/core';

interface TargetInBudgetInput {
  budget: BudgetMonth;
  categoryId: string;
  rule: TargetRule | null;
}

export function targetInBudget({ budget, categoryId, rule }: TargetInBudgetInput): BudgetMonth {
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              target: rule?.amount ?? null,
              targetLikely: null,
              targetGivenUp: 0,
              targetRule: rule,
              targetSetHere: true,
              targetBefore: category.targetSetHere ? category.targetBefore : category.targetRule,
            }
          : category,
      ),
    })),
  };
}

interface ResetTargetInBudgetInput {
  budget: BudgetMonth;
  categoryId: string;
  before: TargetRule;
}

export function resetTargetInBudget({
  budget,
  categoryId,
  before,
}: ResetTargetInBudgetInput): BudgetMonth {
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              target: before.amount,
              targetLikely: null,
              targetGivenUp: 0,
              targetRule: before,
              targetSetHere: false,
              targetBefore: null,
            }
          : category,
      ),
    })),
  };
}
