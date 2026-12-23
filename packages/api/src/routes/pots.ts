import { potSettingsSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext } from './context.ts';

/** Savings pots, kept in step with category groups. */
export function potsRoutes({ pots }: AppContext) {
  return (
    new Hono()
      .get('/pots', async (c) => c.json(await pots.status(), 200))

      /** Every pot, for the sidebar, and which of them it leaves out. */
      .get('/pots/all', async (c) => c.json(await pots.list(), 200))

      .patch('/pots/settings', zValidator('json', potSettingsSchema), async (c) =>
        c.json(await pots.updateSettings(c.req.valid('json')), 200),
      )

      /** Brings in payments made from the pots, which the bank doesn't tell the app about as they happen. */
      .post('/pots/payments', async (c) => c.json({ imported: await pots.bringInPayments() }, 200))

      /** Moves money between the account and its pots to match the budget (or, while switched off, says how it would). */
      .post('/pots/sync', async (c) => c.json(await pots.run(), 200))
  );
}
