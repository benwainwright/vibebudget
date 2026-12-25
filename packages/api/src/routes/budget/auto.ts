import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { HttpStatus } from '../../http-status.ts';
import type { AppContext } from '../context.ts';

const autoBudgetSeenSchema = z.object({ startedAt: z.iso.datetime() });

export function autoBudgetRoutes({ autoBudgeter }: AppContext) {
  return new Hono()
    .post('/budget/auto', async (c) => c.json(await autoBudgeter.run(), HttpStatus.Ok))

    .get('/budget/auto/runs', async (c) => c.json(await autoBudgeter.recent(), HttpStatus.Ok))

    .post('/budget/auto/runs/seen', zValidator('json', autoBudgetSeenSchema), async (c) => {
      await autoBudgeter.markSeen(c.req.valid('json').startedAt);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
