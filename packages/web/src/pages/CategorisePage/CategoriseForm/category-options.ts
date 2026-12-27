import {
  type BillsDue,
  type BudgetMonth,
  INCOME_CATEGORY_ID,
  type Minor,
  type ToCategorise,
} from '@budget/core';
import { partlyFundedBy } from '#src/budget/shown-groups.ts';
import { billsLeft } from '#src/budget/bill-risk.ts';

export interface CategoryOptionDetails {
  readonly id: string;
  readonly name: string;
  readonly group: string;
  readonly available: Minor;
  readonly needs: Minor;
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

export function categoryOptionsFor({
  budget,
  billsDue,
  item,
  isOnBudget,
  find,
}: CategoryOptionsInput): CategoryOptionDetails[] {
  const spent = isOnBudget ? item.amount : 0;
  const due = new Map(billsDue.map((bills) => [bills.categoryId, bills]));
  const words = find.trim().toLowerCase();
  const income = {
    id: INCOME_CATEGORY_ID,
    name: 'Ready to Assign',
    group: '',
    available: budget.readyToAssign,
    needs: 0,
  };
  const categories = budget.groups.flatMap((group) =>
    group.categories.map((category) => ({
      id: category.id,
      name: category.name,
      group: group.name,
      available: category.available,
      needs: partlyFundedBy(category, budget.month),
    })),
  );
  return [...(item.amount > 0 ? [income] : []), ...categories]
    .filter((option) => option.name.toLowerCase().includes(words))
    .map((option) => {
      const left = option.available + spent;
      return { ...option, left, risk: billsLeft(left, due.get(option.id)) };
    });
}
