import { toIsoDate } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppContext } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

const MAX_KEY_LENGTH = 500;
const scopeQuery = z.object({ scope: z.enum(['recent', 'all']).optional() });
const dismissSchema = z.object({ key: z.string().min(1).max(MAX_KEY_LENGTH) });

export function suggestionRoutes({ now, automation }: AppContext) {
  return new Hono()
    .get('/recurring/suggestions', zValidator('query', scopeQuery), async (request) =>
      request.json(await automation.suggestions(toIsoDate(now()), request.req.valid('query').scope), HttpStatus.Ok),
    )

    .post('/recurring/suggestions/dismiss', zValidator('json', dismissSchema), async (request) => {
      await automation.dismissSuggestion(request.req.valid('json').key);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
