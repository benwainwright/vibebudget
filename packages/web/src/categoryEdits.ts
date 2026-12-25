import type { BudgetCategoryLine, BudgetGroupLine, BudgetMonth, Category, CategoryGroup } from '@budget/core';
import type { QueryClient } from '@tanstack/react-query';
import { client, unwrap } from './api.ts';
import { inOrder, isUnsaved, tempId } from './cache.ts';
import { fillShown, laneOf, type Lane } from './components/Sortable.tsx';
import { useOptimistic } from './queries.ts';

export interface CategoriesData {
  groups: CategoryGroup[];
  categories: Category[];
}

/** Groups or categories in the order they're listed. */
export const sorted = <T extends { sortOrder: number }>(items: readonly T[]): T[] => [...items].sort((a, b) => a.sortOrder - b.sortOrder);

const emptyLine = { assigned: 0, activity: 0, available: 0 };
const noTarget = {
  target: null,
  targetFunded: 0,
  targetRule: null,
  targetSetHere: false,
  targetSnoozed: false,
  scheduled: [],
  billsShort: 0,
};

/** A budget month with its groups and categories named, ordered and hidden as the category list has them. New ones have nothing in them. */
export function arrangeBudget(budget: BudgetMonth, { groups, categories }: CategoriesData): BudgetMonth {
  const lines = new Map(budget.groups.flatMap((group) => group.categories).map((line) => [line.id, line]));
  const groupLines = new Map(budget.groups.map((group) => [group.id, group]));
  return {
    ...budget,
    groups: sorted(groups).map(({ id, name }): BudgetGroupLine => {
      const own = sorted(categories.filter((category) => category.groupId === id)).map((category): BudgetCategoryLine => ({
        ...(lines.get(category.id) ?? { ...emptyLine, ...noTarget }),
        id: category.id,
        name: category.name,
        hidden: category.hidden,
      }));
      const total = (of: keyof typeof emptyLine) => own.reduce((sum, line) => sum + line[of], 0);
      return {
        ...groupLines.get(id),
        id,
        name,
        assigned: total('assigned'),
        activity: total('activity'),
        available: total('available'),
        categories: own,
      };
    }),
  };
}

/** Changes the category list, and every cached budget month to match, before the server answers. */
function changeCategories(queryClient: QueryClient, change: (data: CategoriesData) => CategoriesData) {
  // Nothing can be changed until the list has loaded.
  const data = change(queryClient.getQueryData<CategoriesData>(['categories']) as CategoriesData);
  queryClient.setQueryData<CategoriesData>(['categories'], data);
  queryClient.setQueriesData<BudgetMonth>({ queryKey: ['budget'] }, (budget) => budget && arrangeBudget(budget, data));
}

/** Changes show in the category list and the budget at once; the budget's totals are then refetched. */
const AFFECTS = [['categories'], ['budget']];

/** Every change to categories and their groups, made from the budget. */
export function useCategoryEdits() {
  const addGroup = useOptimistic({
    mutationFn: (name: string) => unwrap(client.groups.$post({ json: { name } })),
    affects: AFFECTS,
    update: (queryClient, name) => {
      const group = { id: tempId(), name, sortOrder: Number.MAX_SAFE_INTEGER, potId: null };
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
  const removeGroup = useOptimistic({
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
  const addCategory = useOptimistic({
    mutationFn: (input: { groupId: string; name: string }) => unwrap(client.categories.$post({ json: input })),
    affects: AFFECTS,
    update: (queryClient, { groupId, name }) => {
      const category = { id: tempId(), groupId, name, sortOrder: Number.MAX_SAFE_INTEGER, hidden: false, potId: null };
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
  const removeCategory = useOptimistic({
    mutationFn: ({ id, moveTo }: { id: string; moveTo: string | null }) =>
      unwrap(client.categories[':id'].$delete({ param: { id }, query: moveTo ? { moveTo } : {} })),
    affects: [...AFFECTS, ['transactions'], ['rules'], ['recurring']],
    update: (queryClient, { id }) => {
      changeCategories(queryClient, (data) => ({ ...data, categories: data.categories.filter((category) => category.id !== id) }));
    },
  });
  // A category moved within its group, or into another: its new group, if it changed, then the new order of them all.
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
            ...(groupId && category.id === id ? { groupId } : {}),
          })),
        };
      });
    },
  });
  return { addGroup, updateGroup, removeGroup, reorderGroups, addCategory, updateCategory, removeCategory, moveCategory };
}

export type CategoryEdits = ReturnType<typeof useCategoryEdits>;

/**
 * What to send once a category has been moved on the budget, given the
 * categories each group now shows there. Hidden ones, which the budget leaves
 * out, keep their places.
 */
export function moveAmongShown({ groups, categories }: CategoriesData, id: string, shown: readonly Lane[]) {
  const to = laneOf(shown, id) as Lane;
  const ids = sorted(groups).flatMap((group) => {
    const rest = sorted(categories.filter((category) => category.groupId === group.id && category.id !== id)).map(
      (category) => category.id,
    );
    return group.id === to.id ? fillShown([...rest, id], to.items) : rest;
  });
  const stays = categories.some((category) => category.id === id && category.groupId === to.id);
  return { id, groupId: stays ? null : to.id, ids: ids.filter((categoryId) => !isUnsaved(categoryId)) };
}
