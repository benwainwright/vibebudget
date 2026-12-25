import { useOptimistic } from '../queries/useOptimistic.ts';
import { unwrap } from '../api/unwrap.ts';
import { client } from '../api/client.ts';
import { temporaryId } from '../cache/temporary-id.ts';
import { changeCategories } from './arrange-budget.ts';
import { inOrder } from '../cache/lists.ts';
import type { Category } from '@budget/core';

const AFFECTS = [['categories'], ['budget']];

export function useCategoryEdits() {
  const groupAddition = useOptimistic({
    mutationFn: (name: string) => unwrap(client.groups.$post({ json: { name } })),
    affects: AFFECTS,
    update: (queryClient, name) => {
      const group = { id: temporaryId(), name, sortOrder: Number.MAX_SAFE_INTEGER, potId: null };
      changeCategories(queryClient, (data) => ({ ...data, groups: [...data.groups, group] }));
    },
  });
  const updateGroup = useOptimistic({
    mutationFn: ({ id, ...changes }: { id: string; name?: string; potId?: string | null }) =>
      unwrap(client.groups[':id'].$patch({ param: { id }, json: changes })),
    affects: [...AFFECTS, ['pots']],
    update: (queryClient, { id, ...changes }) => {
      changeCategories(queryClient, (data) => ({
        ...data,
        groups: data.groups.map((group) => (group.id === id ? { ...group, ...changes } : group)),
      }));
    },
  });
  const groupRemoval = useOptimistic({
    mutationFn: ({ id, moveTo }: { id: string; moveTo: string | null }) =>
      unwrap(client.groups[':id'].$delete({ param: { id }, query: moveTo ? { moveTo } : {} })),
    affects: [...AFFECTS, ['transactions'], ['rules'], ['recurring']],
    update: (queryClient, { id }) => {
      changeCategories(queryClient, (data) => ({
        groups: data.groups.filter((group) => group.id !== id),
        categories: data.categories.filter((category) => category.groupId !== id),
      }));
    },
  });
  const reorderGroups = useOptimistic({
    mutationFn: (ids: string[]) => unwrap(client.groups.order.$put({ json: { ids } })),
    affects: AFFECTS,
    update: (queryClient, ids) => {
      changeCategories(queryClient, (data) => ({
        ...data,
        groups: inOrder(data.groups, ids).map((group, index) => ({ ...group, sortOrder: index + 1 })),
      }));
    },
  });
  const categoryAddition = useOptimistic({
    mutationFn: (input: { groupId: string; name: string }) => unwrap(client.categories.$post({ json: input })),
    affects: AFFECTS,
    update: (queryClient, { groupId, name }) => {
      const category = { id: temporaryId(), groupId, name, sortOrder: Number.MAX_SAFE_INTEGER, hidden: false, potId: null };
      changeCategories(queryClient, (data) => ({ ...data, categories: [...data.categories, category] }));
    },
  });
  const updateCategory = useOptimistic({
    mutationFn: ({ id, ...changes }: { id: string } & Partial<Pick<Category, 'name' | 'hidden' | 'potId'>>) =>
      unwrap(client.categories[':id'].$patch({ param: { id }, json: changes })),
    affects: [...AFFECTS, ['pots']],
    update: (queryClient, { id, ...changes }) => {
      changeCategories(queryClient, (data) => ({
        ...data,
        categories: data.categories.map((category) => (category.id === id ? { ...category, ...changes } : category)),
      }));
    },
  });
  const categoryRemoval = useOptimistic({
    mutationFn: ({ id, moveTo }: { id: string; moveTo: string | null }) =>
      unwrap(client.categories[':id'].$delete({ param: { id }, query: moveTo ? { moveTo } : {} })),
    affects: [...AFFECTS, ['transactions'], ['rules'], ['recurring']],
    update: (queryClient, { id }) => {
      changeCategories(queryClient, (data) => ({ ...data, categories: data.categories.filter((category) => category.id !== id) }));
    },
  });
  const moveCategory = useOptimistic({
    mutationFn: async ({ id, groupId, ids }: { id: string; groupId: string | null; ids: string[] }) => {
      if (groupId) await unwrap(client.categories[':id'].$patch({ param: { id }, json: { groupId } }));
      return unwrap(client.categories.order.$put({ json: { ids } }));
    },
    affects: [...AFFECTS, ['pots']],
    update: (queryClient, { id, groupId, ids }) => {
      changeCategories(queryClient, (data) => {
        const order = new Map(ids.map((categoryId, index) => [categoryId, index + 1]));
        return {
          ...data,
          categories: data.categories.map((category) => ({
            ...category,
            sortOrder: order.get(category.id) ?? category.sortOrder,
            ...(groupId && category.id === id && { groupId }),
          })),
        };
      });
    },
  });
  return {
    addGroup: groupAddition,
    updateGroup,
    removeGroup: groupRemoval,
    reorderGroups,
    addCategory: categoryAddition,
    updateCategory,
    removeCategory: categoryRemoval,
    moveCategory,
  };
}

export type CategoryEdits = ReturnType<typeof useCategoryEdits>;
