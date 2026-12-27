import {
  categoryDeletionSchema,
  newCategorySchema,
  newGroupSchema,
  reorderSchema,
  updateCategorySchema,
  updateGroupSchema,
} from '@budget/core';
import type { Tool } from '#src/mcp/tool.ts';
import { idParameter } from '#src/routes/context.ts';

const GROUP_TOOLS: Tool[] = [
  {
    name: 'create_category_group',
    title: 'Add a category group',
    description: 'Add an empty group for categories.',
    method: 'POST',
    path: '/groups',
    body: newGroupSchema,
  },
  {
    name: 'reorder_category_groups',
    title: 'Reorder category groups',
    description: 'Put category groups in the order of ids. Any left out go last.',
    method: 'PUT',
    path: '/groups/order',
    body: reorderSchema,
  },
  {
    name: 'update_category_group',
    title: 'Change a category group',
    description:
      'Rename a group or keep its money in a Monzo pot (potId, or null for none). id is the group.',
    method: 'PATCH',
    path: '/groups/:id',
    params: idParameter,
    body: updateGroupSchema,
  },
  {
    name: 'delete_category_group',
    title: 'Delete a category group',
    description:
      'Delete a group and its categories. moveTo is the category that takes over their transactions and money. id is the group.',
    method: 'DELETE',
    path: '/groups/:id',
    params: idParameter,
    query: categoryDeletionSchema,
  },
];

export const CATEGORY_TOOLS: Tool[] = [
  {
    name: 'list_categories',
    title: 'List categories',
    description:
      'Every category and category group, with its id, order, pot and whether it is hidden.',
    method: 'GET',
    path: '/categories',
  },
  {
    name: 'create_category',
    title: 'Add a category',
    description: 'Add a category to a group.',
    method: 'POST',
    path: '/categories',
    body: newCategorySchema,
  },
  {
    name: 'reorder_categories',
    title: 'Reorder categories',
    description:
      'Put categories in the order of ids. Any left out go last. Auto budget funds categories from the top down.',
    method: 'PUT',
    path: '/categories/order',
    body: reorderSchema,
  },
  {
    name: 'update_category',
    title: 'Change a category',
    description:
      'Rename or hide a category, move it to another group, or keep its money in a Monzo pot (potId, or null for its group’s). id is the category.',
    method: 'PATCH',
    path: '/categories/:id',
    params: idParameter,
    body: updateCategorySchema,
  },
  {
    name: 'delete_category',
    title: 'Delete a category',
    description:
      'Delete a category. moveTo is the category that takes over its transactions and money. id is the category.',
    method: 'DELETE',
    path: '/categories/:id',
    params: idParameter,
    query: categoryDeletionSchema,
  },
  ...GROUP_TOOLS,
];
