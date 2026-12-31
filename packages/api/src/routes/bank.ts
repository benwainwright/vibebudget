import { declareEtag } from '#src/app/answer-not-modified.ts';
import { completeBankLinkSchema, startBankLinkSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, findAppAddress, idParameter } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

function linkRoutes({ deps, bank, jobs }: AppContext) {
  return new Hono()
    .get(
      '/bank/status',
      declareEtag(() => bank.enabled),
      (request) => request.json({ enabled: bank.enabled }, HttpStatus.Ok),
    )

    .post('/bank/links', zValidator('json', startBankLinkSchema), async (request) =>
      request.json(await bank.startLink(request.req.valid('json').redirectOrigin), HttpStatus.Created),
    )

    .post('/bank/links/:id/complete', zValidator('param', idParameter), zValidator('json', completeBankLinkSchema), async (request) => {
      const linked = await bank.completeLink(request.req.valid('param').id, request.req.valid('json').code);
      await jobs.registerWebhooks(findAppAddress(deps, request), 'bank linked');
      return request.json(linked, HttpStatus.Ok);
    });
}

async function syncByHand({ bank, autoBudgeter, jobs }: AppContext, address: string) {
  const before = await autoBudgeter.readBeforeSync();
  const results = await bank.syncAll();
  const autoBudget = await autoBudgeter.runAfterSync({ results, via: 'sync', origin: new URL(address).origin, before });
  const webhooks = await jobs.registerWebhooks(address, 'sync');
  return { results, webhooks, ...(autoBudget && { autoBudget }) };
}

export function createBankRoutes(context: AppContext) {
  const { deps } = context;
  return new Hono()
    .route('/', linkRoutes(context))

    .post('/bank/sync', async (request) => request.json(await syncByHand(context, findAppAddress(deps, request)), HttpStatus.Ok));
}
