import { type BillsDue, type BudgetMonth, INCOME_CATEGORY_ID, type Minor, type ToCategorise } from '@budget/core';
import { billsLeft } from '../../../budget/bill-risk.ts';

export interface CategoryOptionDetails {
  readonly id: string;
  readonly name: string;
  readonly group: string;
  readonly available: Minor;
  readonly left: Minor;
  readonly risk: ReturnType<typeof billsLeft>;
}

interface CategoryOptionsInput {
  readonly budget: BudgetMonth;
  readonly billsDue: readonly BillsDue[];
  readonly item: ToCategorise;
  readonly isOnBudget: boolean;
  readonly find: string;
}

export function categoryOptionsFor({ budget, billsDue, item, isOnBudget, find }: CategoryOptionsInput): CategoryOptionDetails[] {
  const spent = isOnBudget ? item.amount : 0;
  const due = new Map(billsDue.map((bills) => [bills.categoryId, bills]));
  const words = find.trim().toLowerCase();
  const income = { id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Income', available: budget.readyToAssign };
  const categories = budget.groups.flatMap((group) =>
    group.categories.map(({ id, name, available }) => ({ id, name, group: group.name, available })),
  );
  return [...(item.amount > 0 ? [income] : []), ...categories]
    .filter((option) => option.name.toLowerCase().includes(words))
    .map((option) => {
      const left = option.available + spent;
      return { ...option, left, risk: billsLeft(left, due.get(option.id)) };
    });
}
