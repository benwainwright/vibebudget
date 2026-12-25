import { potSettingsSchema, potSpendingSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParam } from './context.ts';
import { HttpStatus } from '../http-status.ts';

/** Savings pots, kept in step with category groups. */
export function potsRoutes({ pots }: AppContext) {
  return (
    new Hono()
      .get('/pots', async (c) => c.json(await pots.status(), HttpStatus.Ok))

      /** Every pot, for the sidebar, and which of them it leaves out. */
      .get('/pots/all', async (c) => c.json(await pots.list(), HttpStatus.Ok))

      .patch('/pots/settings', zValidator('json', potSettingsSchema), async (c) =>
        c.json(await pots.updateSettings(c.req.valid('json')), HttpStatus.Ok),
      )

      /** Makes money put in a pot, by its account's id, count as spent on a category, or stops it. */
      .put('/accounts/:id/spent-on', zValidator('param', idParam), zValidator('json', potSpendingSchema), async (c) =>
        c.json(await pots.spendOn(c.req.valid('param').id, c.req.valid('json').categoryId), HttpStatus.Ok),
      )

      /** Brings in payments made from the pots, which the bank doesn't tell the app about as they happen. */
      .post('/pots/payments', async (c) => c.json({ imported: await pots.bringInPayments() }, HttpStatus.Ok))

      /** Moves money between the account and its pots to match the budget (or, while switched off, says how it would). */
      .post('/pots/sync', async (c) => c.json(await pots.run(), HttpStatus.Ok))
  );
}
