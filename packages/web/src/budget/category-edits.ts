import { sentOnce } from '#src/offline/sent-once.ts';
import { categoryNamed } from '#src/offline/describe-change.ts';
import { inTurn } from '#src/offline/in-turn.ts';
import { hasText, required, type Category } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { temporaryId } from '#src/cache/temporary-id.ts';
import type { OptimisticOptions } from '#src/queries/useOptimistic.ts';
import { changeCategories } from './arrange-budget.ts';

export const AFFECTED_BY_EDITS = [['categories'], ['budget']];

export const AFFECTED_BY_REMOVALS = [
  ...AFFECTED_BY_EDITS,
  ['transactions'],
  ['rules'],
  ['recurring'],
  ['accounts'],
];

export interface Removal {
  readonly id: string;
  readonly moveTo: string | null;
}

interface NewCategory {
  readonly groupId: string;
  readonly name: string;
}

interface CategoryMove {
  readonly id: string;
  readonly groupId: string | null;
  readonly ids: string[];
}

type CategoryChanges = { readonly id: string } & Partial<
  Pick<Category, 'name' | 'hidden' | 'potId'>
>;

export const CATEGORY_ADDITION: OptimisticOptions<NewCategory, unknown> = {
  mutationFn: (json) => unwrap(client.categories.$post({ json }, sentOnce())),
  kept: ({ name }) => ({ label: `Add the category ${name}` }),
  affects: AFFECTED_BY_EDITS,
  update: (queryClient, { groupId, name }) => {
    const category = {
      id: temporaryId(),
      groupId,
      name,
      sortOrder: Number.MAX_SAFE_INTEGER,
      hidden: false,
      potId: null,
    };
    changeCategories(queryClient, (data) => ({
      ...data,
      categories: [...data.categories, category],
    }));
  },
};

export const CATEGORY_CHANGE: OptimisticOptions<CategoryChanges, unknown> = {
  mutationFn: ({ id, ...changes }) =>
    unwrap(client.categories[':id'].$patch({ param: { id }, json: changes }, sentOnce())),
  kept: ({ id, potId }, queryClient) =>
    potId === undefined
      ? { label: `Change the category ${categoryNamed(queryClient, id)}` }
      : undefined,
  affects: [...AFFECTED_BY_EDITS, ['pots']],
  update: (queryClient, { id, ...changes }) => {
    changeCategories(queryClient, (data) => ({
      ...data,
      categories: data.categories.map((category) =>
        category.id === id ? { ...category, ...changes } : category,
      ),
    }));
  },
};

export const CATEGORY_REMOVAL: OptimisticOptions<Removal, unknown> = {
  mutationFn: ({ id, moveTo }) =>
    unwrap(
      client.categories[':id'].$delete({ param: { id }, query: hasText(moveTo) ? { moveTo } : {} }),
    ),
  affects: AFFECTED_BY_REMOVALS,
  update: (queryClient, { id }) => {
    changeCategories(queryClient, (data) => ({
      ...data,
      categories: data.categories.filter((category) => category.id !== id),
    }));
  },
};

function moved(categories: readonly Category[], { id, groupId, ids }: CategoryMove): Category[] {
  const order = new Map(ids.map((categoryId, index) => [categoryId, index + 1]));
  return categories.map((category) => ({
    ...category,
    sortOrder: order.get(category.id) ?? category.sortOrder,
    ...(hasText(groupId) && category.id === id && { groupId }),
  }));
}

export const CATEGORY_MOVE: OptimisticOptions<CategoryMove, unknown> = {
  mutationFn: ({ id, groupId, ids }) => {
    const regroup = () =>
      unwrap(
        client.categories[':id'].$patch(
          { param: { id }, json: { groupId: required(groupId) } },
          sentOnce(),
        ),
      );
    const reorder = () => unwrap(client.categories.order.$put({ json: { ids } }, sentOnce()));
    return inTurn(hasText(groupId) ? [regroup, reorder] : [reorder]);
  },
  kept: ({ id }, queryClient) => ({ label: `Move the category ${categoryNamed(queryClient, id)}` }),
  affects: [...AFFECTED_BY_EDITS, ['pots']],
  update: (queryClient, move) => {
    changeCategories(queryClient, (data) => ({
      ...data,
      categories: moved(data.categories, move),
    }));
  },
};
