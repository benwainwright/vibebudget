import type {
  BudgetCategoryLine,
  BudgetMonth,
  Category,
  CategoryGroup,
  TargetRule,
} from '@budget/core';

export const MONTHLY: TargetRule = {
  amount: 1000,
  every: 1,
  unit: 'month',
  start: '2026-01-01',
} as unknown as TargetRule;

export const line = (id: string, fields: Partial<BudgetCategoryLine> = {}): BudgetCategoryLine => ({
  id,
  name: id,
  hidden: false,
  target: null,
  targetFunded: 0,
  targetRule: null,
  targetSetHere: false,
  targetSnoozed: false,
  assigned: 0,
  activity: 0,
  available: 0,
  scheduled: [],
  billsShort: 0,
  ...fields,
});

export function budgetOf(month: string, groups: Record<string, BudgetCategoryLine[]>): BudgetMonth {
  const totals = (lines: readonly BudgetCategoryLine[]) => ({
    assigned: lines.reduce((sum, { assigned }) => sum + assigned, 0),
    activity: lines.reduce((sum, { activity }) => sum + activity, 0),
    available: lines.reduce((sum, { available }) => sum + available, 0),
  });
  return {
    month,
    readyToAssign: 10_000,
    income: 0,
    overspentLastMonth: 0,
    uncategorised: 0,
    ...totals(Object.values(groups).flat()),
    groups: Object.entries(groups).map(([id, categories]) => ({
      id,
      name: id,
      ...totals(categories),
      categories,
    })),
  };
}

export const lineIn = (budget: BudgetMonth, id: string) =>
  budget.groups.flatMap(({ categories }) => categories).find((category) => category.id === id);

export const savedGroup = (id: string, sortOrder: number): CategoryGroup => ({
  id,
  name: id,
  sortOrder,
  potId: null,
});

export const savedCategory = (
  id: string,
  fields: Pick<Category, 'groupId' | 'sortOrder'>,
): Category => ({
  id,
  name: id,
  hidden: false,
  potId: null,
  ...fields,
});
