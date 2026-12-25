import { toIsoDate } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppContext } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

const MAX_KEY_LENGTH = 500;
const scopeQuery = z.object({ scope: z.enum(['recent', 'all']).optional() });
const dismissSchema = z.object({ key: z.string().min(1).max(MAX_KEY_LENGTH) });

/** Payments that look like a schedule nobody has set up. */
export function suggestionRoutes({ now, automation }: AppContext) {
  return (
    new Hono()
      /** Payments that repeat but have no schedule yet, newest first. */
      .get('/recurring/suggestions', zValidator('query', scopeQuery), async (c) =>
        c.json(await automation.suggestions(toIsoDate(now()), c.req.valid('query').scope), HttpStatus.Ok),
      )

      /** Stops suggesting a schedule for a pattern. */
      .post('/recurring/suggestions/dismiss', zValidator('json', dismissSchema), async (c) => {
        await automation.dismissSuggestion(c.req.valid('json').key);
        return c.json({ ok: true }, HttpStatus.Ok);
      })
  );
}
