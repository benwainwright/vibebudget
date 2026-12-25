import {
  createCategorySchema,
  createGroupSchema,
  deleteCategorySchema,
  reorderSchema,
  updateCategorySchema,
  updateGroupSchema,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParam } from './context.ts';
import { HttpStatus } from '../http-status.ts';

/** The groups categories are in. */
function groupRoutes({ repository }: AppContext) {
  return new Hono()
    .post('/groups', zValidator('json', createGroupSchema), async (c) =>
      c.json(await repository.categories.createGroup(c.req.valid('json').name), HttpStatus.Created),
    )

    .put('/groups/order', zValidator('json', reorderSchema), async (c) =>
      c.json(await repository.categories.reorderGroups(c.req.valid('json').ids), HttpStatus.Ok),
    )

    .patch('/groups/:id', zValidator('param', idParam), zValidator('json', updateGroupSchema), async (c) =>
      c.json(await repository.categories.updateGroup(c.req.valid('param').id, c.req.valid('json')), HttpStatus.Ok),
    )

    .delete('/groups/:id', zValidator('param', idParam), zValidator('query', deleteCategorySchema), async (c) => {
      await repository.categories.deleteGroup(c.req.valid('param').id, c.req.valid('query').moveTo);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}

/** Category groups and categories. */
export function categoriesRoutes(context: AppContext) {
  const { repository } = context;
  return new Hono()
    .route('/', groupRoutes(context))

    .get('/categories', async (c) => {
      const [groups, categories] = await Promise.all([repository.categories.listGroups(), repository.categories.listCategories()]);
      return c.json({ groups, categories }, HttpStatus.Ok);
    })

    .put('/categories/order', zValidator('json', reorderSchema), async (c) =>
      c.json(await repository.categories.reorderCategories(c.req.valid('json').ids), HttpStatus.Ok),
    )

    .post('/categories', zValidator('json', createCategorySchema), async (c) => {
      const { groupId, name } = c.req.valid('json');
      return c.json(await repository.categories.createCategory(groupId, name), HttpStatus.Created);
    })

    .patch('/categories/:id', zValidator('param', idParam), zValidator('json', updateCategorySchema), async (c) =>
      c.json(await repository.categories.updateCategory(c.req.valid('param').id, c.req.valid('json')), HttpStatus.Ok),
    )

    .delete('/categories/:id', zValidator('param', idParam), zValidator('query', deleteCategorySchema), async (c) => {
      await repository.categoryDeletion.deleteCategory(c.req.valid('param').id, c.req.valid('query').moveTo);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
