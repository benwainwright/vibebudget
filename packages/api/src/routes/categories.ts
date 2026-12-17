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

/** Category groups and categories. */
export function categoriesRoutes({ repository }: AppContext) {
  return new Hono()
    .get('/categories', async (c) => {
      const [groups, categories] = await Promise.all([repository.listGroups(), repository.listCategories()]);
      return c.json({ groups, categories }, 200);
    })

    .post('/groups', zValidator('json', createGroupSchema), async (c) =>
      c.json(await repository.createGroup(c.req.valid('json').name), 201),
    )

    .put('/groups/order', zValidator('json', reorderSchema), async (c) =>
      c.json(await repository.reorderGroups(c.req.valid('json').ids), 200),
    )

    .put('/categories/order', zValidator('json', reorderSchema), async (c) =>
      c.json(await repository.reorderCategories(c.req.valid('json').ids), 200),
    )

    .patch('/groups/:id', zValidator('param', idParam), zValidator('json', updateGroupSchema), async (c) =>
      c.json(await repository.updateGroup(c.req.valid('param').id, c.req.valid('json')), 200),
    )

    .delete('/groups/:id', zValidator('param', idParam), zValidator('query', deleteCategorySchema), async (c) => {
      await repository.deleteGroup(c.req.valid('param').id, c.req.valid('query').moveTo);
      return c.json({ ok: true }, 200);
    })

    .post('/categories', zValidator('json', createCategorySchema), async (c) => {
      const { groupId, name } = c.req.valid('json');
      return c.json(await repository.createCategory(groupId, name), 201);
    })

    .patch('/categories/:id', zValidator('param', idParam), zValidator('json', updateCategorySchema), async (c) =>
      c.json(await repository.updateCategory(c.req.valid('param').id, c.req.valid('json')), 200),
    )

    .delete('/categories/:id', zValidator('param', idParam), zValidator('query', deleteCategorySchema), async (c) => {
      await repository.deleteCategory(c.req.valid('param').id, c.req.valid('query').moveTo);
      return c.json({ ok: true }, 200);
    });
}
