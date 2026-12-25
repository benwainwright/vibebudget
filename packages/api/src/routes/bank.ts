import { completeBankLinkSchema, startBankLinkSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, appAddress, idParameter } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

function linkRoutes({ deps, bank, jobs }: AppContext) {
  return new Hono()
    .get('/bank/status', (request) => request.json({ enabled: bank.enabled }, HttpStatus.Ok))

    .post('/bank/links', zValidator('json', startBankLinkSchema), async (request) =>
      request.json(await bank.startLink(request.req.valid('json').redirectOrigin), HttpStatus.Created),
    )

    .post('/bank/links/:id/complete', zValidator('param', idParameter), zValidator('json', completeBankLinkSchema), async (request) => {
      const linked = await bank.completeLink(request.req.valid('param').id, request.req.valid('json').code);
      await jobs.registerWebhooks(appAddress(deps, request), 'bank linked');
      return request.json(linked, HttpStatus.Ok);
    });
}

async function syncByHand({ bank, autoBudgeter, jobs }: AppContext, address: string) {
  const before = await autoBudgeter.beforeSync();
  const results = await bank.syncAll();
  const autoBudget = await autoBudgeter.afterSync({ results, via: 'sync', origin: new URL(address).origin, before });
  const webhooks = await jobs.registerWebhooks(address, 'sync');
  return { results, webhooks, ...(autoBudget && { autoBudget }) };
}

export function bankRoutes(context: AppContext) {
  const { deps, jobs } = context;
  return new Hono()
    .route('/', linkRoutes(context))

    .get('/bank/webhooks', async (request) => request.json(await jobs.webhookStatuses(), HttpStatus.Ok))

    .post('/bank/webhooks/check', async (request) => {
      await jobs.registerWebhooks(appAddress(deps, request), 'checked by hand');
      return request.json(await jobs.webhookStatuses(), HttpStatus.Ok);
    })

    .post('/bank/sync', async (request) => request.json(await syncByHand(context, appAddress(deps, request)), HttpStatus.Ok));
}
