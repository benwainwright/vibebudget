import {
  newCategorySchema,
  newGroupSchema,
  categoryDeletionSchema,
  reorderSchema,
  updateCategorySchema,
  updateGroupSchema,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

function groupRoutes({ withData }: AppContext) {
  return new Hono()
    .post('/groups', withData({ write: ['categories'] }), zValidator('json', newGroupSchema), async (request) =>
      request.json(await request.var.data.categories.createGroup(request.req.valid('json').name), HttpStatus.Created),
    )

    .put('/groups/order', withData({ write: ['categories'] }), zValidator('json', reorderSchema), async (request) =>
      request.json(await request.var.data.categories.reorderGroups(request.req.valid('json').ids), HttpStatus.Ok),
    )

    .patch(
      '/groups/:id',
      withData({ write: ['categories'] }),
      zValidator('param', idParameter),
      zValidator('json', updateGroupSchema),
      async (request) =>
        request.json(
          await request.var.data.categories.updateGroup(request.req.valid('param').id, request.req.valid('json')),
          HttpStatus.Ok,
        ),
    )

    .delete(
      '/groups/:id',
      withData({ write: ['categories'] }),
      zValidator('param', idParameter),
      zValidator('query', categoryDeletionSchema),
      async (request) => {
        await request.var.data.categories.deleteGroup(request.req.valid('param').id, request.req.valid('query').moveTo);
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}

function createCategoryChangeRoutes({ withData }: AppContext) {
  return new Hono()
    .patch(
      '/categories/:id',
      withData({ write: ['categories'] }),
      zValidator('param', idParameter),
      zValidator('json', updateCategorySchema),
      async (request) =>
        request.json(
          await request.var.data.categories.updateCategory(request.req.valid('param').id, request.req.valid('json')),
          HttpStatus.Ok,
        ),
    )

    .delete(
      '/categories/:id',
      withData({ write: ['categoryDeletion'] }),
      zValidator('param', idParameter),
      zValidator('query', categoryDeletionSchema),
      async (request) => {
        await request.var.data.categoryDeletion.deleteCategory(request.req.valid('param').id, request.req.valid('query').moveTo);
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}

export function createCategoriesRoutes(context: AppContext) {
  const { withData } = context;
  return new Hono()
    .route('/', groupRoutes(context))

    .get('/categories', withData({ read: ['categories.listGroups', 'categories.listCategories'] }), async (request) => {
      const [groups, categories] = await Promise.all([
        request.var.data.categories.listGroups(),
        request.var.data.categories.listCategories(),
      ]);
      return request.json({ groups, categories }, HttpStatus.Ok);
    })

    .put('/categories/order', withData({ write: ['categories'] }), zValidator('json', reorderSchema), async (request) =>
      request.json(await request.var.data.categories.reorderCategories(request.req.valid('json').ids), HttpStatus.Ok),
    )

    .post('/categories', withData({ write: ['categories'] }), zValidator('json', newCategorySchema), async (request) => {
      const { groupId, name } = request.req.valid('json');
      return request.json(await request.var.data.categories.createCategory(groupId, name), HttpStatus.Created);
    })

    .route('/', createCategoryChangeRoutes(context));
}
