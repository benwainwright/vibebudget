import { sentOnce } from '#src/offline/sent-once.ts';
import { hasText } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { inOrder } from '#src/cache/lists.ts';
import { temporaryId } from '#src/cache/temporary-id.ts';
import type { OptimisticOptions } from '#src/queries/useOptimistic.ts';
import { changeCategories } from './arrange-budget.ts';
import { AFFECTED_BY_EDITS, AFFECTED_BY_REMOVALS, type Removal } from './category-edits.ts';

interface GroupChanges {
  readonly id: string;
  readonly name?: string;
  readonly potId?: string | null;
}

export const GROUP_ADDITION: OptimisticOptions<string, unknown> = {
  mutationFn: (name) => unwrap(client.groups.$post({ json: { name } }, sentOnce())),
  kept: (name) => ({ label: `Add the group ${name}` }),
  affects: AFFECTED_BY_EDITS,
  update: (queryClient, name) => {
    const group = { id: temporaryId(), name, sortOrder: Number.MAX_SAFE_INTEGER, potId: null };
    changeCategories(queryClient, (data) => ({ ...data, groups: [...data.groups, group] }));
  },
};

export const GROUP_CHANGE: OptimisticOptions<GroupChanges, unknown> = {
  mutationFn: ({ id, ...changes }) =>
    unwrap(client.groups[':id'].$patch({ param: { id }, json: changes }, sentOnce())),
  kept: ({ name, potId }) =>
    potId === undefined ? { label: `Rename a group to ${String(name)}` } : undefined,
  affects: [...AFFECTED_BY_EDITS, ['pots']],
  update: (queryClient, { id, ...changes }) => {
    changeCategories(queryClient, (data) => ({
      ...data,
      groups: data.groups.map((group) => (group.id === id ? { ...group, ...changes } : group)),
    }));
  },
};

export const GROUP_REMOVAL: OptimisticOptions<Removal, unknown> = {
  mutationFn: ({ id, moveTo }) =>
    unwrap(
      client.groups[':id'].$delete({ param: { id }, query: hasText(moveTo) ? { moveTo } : {} }),
    ),
  affects: AFFECTED_BY_REMOVALS,
  update: (queryClient, { id }) => {
    changeCategories(queryClient, (data) => ({
      groups: data.groups.filter((group) => group.id !== id),
      categories: data.categories.filter((category) => category.groupId !== id),
    }));
  },
};

export const GROUP_ORDER: OptimisticOptions<string[], unknown> = {
  mutationFn: (ids) => unwrap(client.groups.order.$put({ json: { ids } }, sentOnce())),
  kept: () => ({ label: 'Reorder the category groups' }),
  affects: AFFECTED_BY_EDITS,
  update: (queryClient, ids) => {
    changeCategories(queryClient, (data) => ({
      ...data,
      groups: inOrder(data.groups, ids).map((group, index) => ({ ...group, sortOrder: index + 1 })),
    }));
  },
};
