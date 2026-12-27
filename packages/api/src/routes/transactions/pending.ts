import { pendingCategorySchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppContext } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

export const pendingParameter = z.object({
  accountId: z.string().min(1),
  importId: z.string().min(1),
});
export const pendingQuery = z.object({ accountId: z.string().min(1).optional() });

export function pendingRoutes({ repository }: AppContext) {
  return new Hono()
    .put(
      '/pending/:accountId/:importId',
      zValidator('param', pendingParameter),
      zValidator('json', pendingCategorySchema),
      async (request) => {
        const { accountId, importId } = request.req.valid('param');
        return request.json(
          await repository.pending.categorisePending({
            accountId,
            importId,
            choice: request.req.valid('json'),
          }),
          HttpStatus.Ok,
        );
      },
    )

    .post(
      '/pending/:accountId/:importId/settle',
      zValidator('param', pendingParameter),
      async (request) => {
        const { accountId, importId } = request.req.valid('param');
        return request.json(
          await repository.imports.settlePending(accountId, importId),
          HttpStatus.Ok,
        );
      },
    )

    .get('/pending', zValidator('query', pendingQuery), async (request) =>
      request.json(
        await repository.pending.listPending(request.req.valid('query').accountId),
        HttpStatus.Ok,
      ),
    );
}
