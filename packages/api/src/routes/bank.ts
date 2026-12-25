import { completeBankLinkSchema, institutionsQuerySchema, startBankLinkSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { type Context, Hono } from 'hono';
import { type AppContext, appAddress, idParam } from './context.ts';

/** Linking and syncing your banks. What happens to them in the background is in routes/background.ts. */
export function bankRoutes({ deps, bank, autoBudgeter, jobs }: AppContext) {
  const { registerWebhooks, webhookStatuses } = jobs;
  const address = (c: Context) => appAddress(deps, c);
  return (
    new Hono()
      .get('/bank/status', (c) => c.json({ enabled: bank.enabled, providers: bank.providerIds }, 200))

      .get('/bank/institutions', zValidator('query', institutionsQuerySchema), async (c) => {
        const { country, provider } = c.req.valid('query');
        return c.json(await bank.institutions(country, provider), 200);
      })

      .post('/bank/links', zValidator('json', startBankLinkSchema), async (c) => {
        const { institutionId, redirectOrigin, provider } = c.req.valid('json');
        return c.json(await bank.startLink(institutionId, redirectOrigin, provider), 201);
      })

      .post('/bank/links/:id/complete', zValidator('param', idParam), zValidator('json', completeBankLinkSchema), async (c) => {
        const linked = await bank.completeLink(c.req.valid('param').id, c.req.valid('json').code);
        await registerWebhooks(address(c), 'bank linked');
        return c.json(linked, 200);
      })

      /** How each Monzo account's webhook stands. */
      .get('/bank/webhooks', async (c) => c.json(await webhookStatuses(), 200))

      /** Makes sure Monzo has each account's webhook, at the app's address, without waiting for the daily sync. */
      .post('/bank/webhooks/check', async (c) => {
        await registerWebhooks(address(c), 'checked by hand');
        return c.json(await webhookStatuses(), 200);
      })

      .post('/bank/sync', async (c) => {
        const before = await autoBudgeter.beforeSync();
        const results = await bank.syncAll();
        const autoBudget = await autoBudgeter.afterSync(results, 'sync', new URL(address(c)).origin, before);
        // So webhooks can be put right without waiting for the daily sync.
        const webhooks = await registerWebhooks(address(c), 'sync');
        return c.json({ results, webhooks, ...(autoBudget ? { autoBudget } : {}) }, 200);
      })
  );
}
