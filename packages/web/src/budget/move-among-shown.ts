import { requirePresent } from '@budget/core';
import { type CategoriesData, sortItems } from './arrange-budget.ts';
import { type Lane, findLaneOf, fillShown } from '#src/components/core/Sortable/lanes.ts';
import { isUnsaved } from '#src/cache/temporary-id.ts';

interface MoveAmongShownInput {
  categoriesData: CategoriesData;
  id: string;
  shown: readonly Lane[];
}

export function moveAmongShown({ categoriesData: { groups, categories }, id, shown }: MoveAmongShownInput) {
  const to = requirePresent(findLaneOf(shown, id));
  const ids = sortItems(groups).flatMap((group) => {
    const rest = sortItems(categories.filter((category) => category.groupId === group.id && category.id !== id)).map(
      (category) => category.id,
    );
    return group.id === to.id ? fillShown([...rest, id], to.items) : rest;
  });
  const isStays = categories.some((category) => category.id === id && category.groupId === to.id);
  return { id, groupId: isStays ? null : to.id, ids: ids.filter((categoryId) => !isUnsaved(categoryId)) };
}
