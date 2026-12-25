import { type BudgetMonth, INCOME_CATEGORY_ID } from '@budget/core';
import type { CategoryChoice } from '../../../components/CategoryChoices/CategoryChoices.tsx';

interface MovePlacesInput {
  readonly budget: BudgetMonth;
  readonly categoryId: string;
  readonly find: string;
}

export function movePlaces({ budget, categoryId, find }: MovePlacesInput): CategoryChoice[] {
  const words = find.trim().toLowerCase();
  const categories = budget.groups.flatMap((group) =>
    group.categories
      .filter((candidate) => candidate.id !== categoryId)
      .map(({ id, name, available }) => ({ id, name, group: group.name, available })),
  );
  return [{ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Unassigned', available: budget.readyToAssign }, ...categories].filter(
    (place) => place.name.toLowerCase().includes(words),
  );
}
