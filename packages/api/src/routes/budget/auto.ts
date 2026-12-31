import { declareResponseEtag } from '#src/app/answer-not-modified.ts';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { HttpStatus } from '#src/http-status.ts';
import type { AppContext } from '#src/routes/context.ts';

export const autoBudgetSeenSchema = z.object({ startedAt: z.iso.datetime() });

export function createAutoBudgetRoutes({ autoBudgeter }: AppContext) {
  return new Hono()
    .post('/budget/auto', async (request) => request.json(await autoBudgeter.run(), HttpStatus.Ok))

    .get('/budget/auto/runs', declareResponseEtag, async (request) => request.json(await autoBudgeter.listRecent(), HttpStatus.Ok))

    .post('/budget/auto/runs/seen', zValidator('json', autoBudgetSeenSchema), async (request) => {
      await autoBudgeter.markSeen(request.req.valid('json').startedAt);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
