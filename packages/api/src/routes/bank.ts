import { completeBankLinkSchema, startBankLinkSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, appAddress, idParam } from './context.ts';
import { HttpStatus } from '../http-status.ts';

/** Linking Monzo accounts. */
function linkRoutes({ deps, bank, jobs }: AppContext) {
  return new Hono()
    .get('/bank/status', (c) => c.json({ enabled: bank.enabled }, HttpStatus.Ok))

    .post('/bank/links', zValidator('json', startBankLinkSchema), async (c) =>
      c.json(await bank.startLink(c.req.valid('json').redirectOrigin), HttpStatus.Created),
    )

    .post('/bank/links/:id/complete', zValidator('param', idParam), zValidator('json', completeBankLinkSchema), async (c) => {
      const linked = await bank.completeLink(c.req.valid('param').id, c.req.valid('json').code);
      await jobs.registerWebhooks(appAddress(deps, c), 'bank linked');
      return c.json(linked, HttpStatus.Ok);
    });
}

async function syncByHand({ bank, autoBudgeter, jobs }: AppContext, address: string) {
  const before = await autoBudgeter.beforeSync();
  const results = await bank.syncAll();
  const autoBudget = await autoBudgeter.afterSync(results, 'sync', new URL(address).origin, before);
  // So webhooks can be put right without waiting for the daily sync.
  const webhooks = await jobs.registerWebhooks(address, 'sync');
  return { results, webhooks, ...(autoBudget ? { autoBudget } : {}) };
}

/** Linking and syncing Monzo. What happens in the background is in routes/background. */
export function bankRoutes(context: AppContext) {
  const { deps, jobs } = context;
  return (
    new Hono()
      .route('/', linkRoutes(context))

      /** How each Monzo account's webhook stands. */
      .get('/bank/webhooks', async (c) => c.json(await jobs.webhookStatuses(), HttpStatus.Ok))

      /** Makes sure Monzo has each account's webhook, at the app's address, without waiting for the daily sync. */
      .post('/bank/webhooks/check', async (c) => {
        await jobs.registerWebhooks(appAddress(deps, c), 'checked by hand');
        return c.json(await jobs.webhookStatuses(), HttpStatus.Ok);
      })

      .post('/bank/sync', async (c) => c.json(await syncByHand(context, appAddress(deps, c)), HttpStatus.Ok))
  );
}
