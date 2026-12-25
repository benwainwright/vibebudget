import { pendingCategorySchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppContext } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

const pendingParam = z.object({ accountId: z.string().min(1), importId: z.string().min(1) });
const pendingQuery = z.object({ accountId: z.string().min(1).optional() });

export function pendingRoutes({ repository }: AppContext) {
  return new Hono()
    .put('/pending/:accountId/:importId', zValidator('param', pendingParam), zValidator('json', pendingCategorySchema), async (c) => {
      const { accountId, importId } = c.req.valid('param');
      return c.json(await repository.pending.categorisePending(accountId, importId, c.req.valid('json')), HttpStatus.Ok);
    })

    .post('/pending/:accountId/:importId/settle', zValidator('param', pendingParam), async (c) => {
      const { accountId, importId } = c.req.valid('param');
      return c.json(await repository.imports.settlePending(accountId, importId), HttpStatus.Ok);
    })

    .get('/pending', zValidator('query', pendingQuery), async (c) =>
      c.json(await repository.pending.listPending(c.req.valid('query').accountId), HttpStatus.Ok),
    );
}
