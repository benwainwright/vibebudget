import { type BudgetMonth, INCOME_CATEGORY_ID } from '@budget/core';
import { computePartlyFundedBy } from '#src/budget/shown-groups.ts';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import type { CategoryChoice } from '#src/components/domain/categories/CategoryChoices.tsx';

interface MovePlacesInput {
  readonly budget: BudgetMonth;
  readonly categoryId: string;
  readonly find: string;
}

export function movePlaces({ budget, categoryId, find }: MovePlacesInput): CategoryChoice[] {
  const words = find.trim().toLowerCase();
  const categories = budget.groups.flatMap((group) =>
    group.categories
      .filter((candidate) => candidate.id !== categoryId && !isUnsaved(candidate.id))
      .map((place) => ({
        id: place.id,
        name: place.name,
        group: group.name,
        available: place.available,
        needs: computePartlyFundedBy(place, budget.month),
      })),
  );
  return [{ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: '', available: budget.readyToAssign }, ...categories].filter((place) =>
    place.name.toLowerCase().includes(words),
  );
}
