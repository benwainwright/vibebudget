import { potSettingsSchema, potSpendingSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParam } from './context.ts';
import { HttpStatus } from '../http-status.ts';

export function potsRoutes({ pots }: AppContext) {
  return new Hono()
    .get('/pots', async (c) => c.json(await pots.status(), HttpStatus.Ok))

    .get('/pots/all', async (c) => c.json(await pots.list(), HttpStatus.Ok))

    .patch('/pots/settings', zValidator('json', potSettingsSchema), async (c) =>
      c.json(await pots.updateSettings(c.req.valid('json')), HttpStatus.Ok),
    )

    .put('/accounts/:id/spent-on', zValidator('param', idParam), zValidator('json', potSpendingSchema), async (c) =>
      c.json(await pots.spendOn(c.req.valid('param').id, c.req.valid('json').categoryId), HttpStatus.Ok),
    )

    .post('/pots/payments', async (c) => c.json({ imported: await pots.bringInPayments() }, HttpStatus.Ok))

    .post('/pots/sync', async (c) => c.json(await pots.run(), HttpStatus.Ok));
}
