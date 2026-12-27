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

function groupRoutes({ repository }: AppContext) {
  return new Hono()
    .post('/groups', zValidator('json', newGroupSchema), async (request) =>
      request.json(
        await repository.categories.createGroup(request.req.valid('json').name),
        HttpStatus.Created,
      ),
    )

    .put('/groups/order', zValidator('json', reorderSchema), async (request) =>
      request.json(
        await repository.categories.reorderGroups(request.req.valid('json').ids),
        HttpStatus.Ok,
      ),
    )

    .patch(
      '/groups/:id',
      zValidator('param', idParameter),
      zValidator('json', updateGroupSchema),
      async (request) =>
        request.json(
          await repository.categories.updateGroup(
            request.req.valid('param').id,
            request.req.valid('json'),
          ),
          HttpStatus.Ok,
        ),
    )

    .delete(
      '/groups/:id',
      zValidator('param', idParameter),
      zValidator('query', categoryDeletionSchema),
      async (request) => {
        await repository.categories.deleteGroup(
          request.req.valid('param').id,
          request.req.valid('query').moveTo,
        );
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}

export function categoriesRoutes(context: AppContext) {
  const { repository } = context;
  return new Hono()
    .route('/', groupRoutes(context))

    .get('/categories', async (request) => {
      const [groups, categories] = await Promise.all([
        repository.categories.listGroups(),
        repository.categories.listCategories(),
      ]);
      return request.json({ groups, categories }, HttpStatus.Ok);
    })

    .put('/categories/order', zValidator('json', reorderSchema), async (request) =>
      request.json(
        await repository.categories.reorderCategories(request.req.valid('json').ids),
        HttpStatus.Ok,
      ),
    )

    .post('/categories', zValidator('json', newCategorySchema), async (request) => {
      const { groupId, name } = request.req.valid('json');
      return request.json(
        await repository.categories.createCategory(groupId, name),
        HttpStatus.Created,
      );
    })

    .patch(
      '/categories/:id',
      zValidator('param', idParameter),
      zValidator('json', updateCategorySchema),
      async (request) =>
        request.json(
          await repository.categories.updateCategory(
            request.req.valid('param').id,
            request.req.valid('json'),
          ),
          HttpStatus.Ok,
        ),
    )

    .delete(
      '/categories/:id',
      zValidator('param', idParameter),
      zValidator('query', categoryDeletionSchema),
      async (request) => {
        await repository.categoryDeletion.deleteCategory(
          request.req.valid('param').id,
          request.req.valid('query').moveTo,
        );
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}
