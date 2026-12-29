import { responseEtag } from '#src/app/answer-not-modified.ts';
import { potSettingsSchema, potSpendingSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

export function potsRoutes({ pots }: AppContext) {
  return new Hono()
    .get('/pots', responseEtag, async (request) => request.json(await pots.status(), HttpStatus.Ok))

    .get('/pots/all', responseEtag, async (request) => request.json(await pots.list(), HttpStatus.Ok))

    .patch('/pots/settings', zValidator('json', potSettingsSchema), async (request) =>
      request.json(await pots.updateSettings(request.req.valid('json')), HttpStatus.Ok),
    )

    .put('/accounts/:id/spent-on', zValidator('param', idParameter), zValidator('json', potSpendingSchema), async (request) =>
      request.json(await pots.spendOn(request.req.valid('param').id, request.req.valid('json').categoryId), HttpStatus.Ok),
    )

    .post('/pots/payments', async (request) => request.json({ imported: await pots.bringInPayments() }, HttpStatus.Ok))

    .post('/pots/sync', async (request) => request.json(await pots.run(), HttpStatus.Ok));
}
