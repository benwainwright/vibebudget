import { SCHEDULES, declareDataEtag } from '#src/app/data-etag.ts';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppContext } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

const MAX_KEY_LENGTH = 500;
export const scopeQuery = z.object({ scope: z.enum(['recent', 'all']).optional() });
export const dismissSchema = z.object({ key: z.string().min(1).max(MAX_KEY_LENGTH) });

export function createSuggestionRoutes({ readToday: today, automation, repository }: AppContext) {
  return new Hono()
    .get(
      '/recurring/suggestions',
      declareDataEtag(repository, {
        sources: [...SCHEDULES, 'transactions', 'categories', 'accounts', 'payee_tags', 'settings', 'dismissedScheduleSuggestions'],
        today,
      }),
      zValidator('query', scopeQuery),
      async (request) => request.json(await automation.listSuggestions(today(), request.req.valid('query').scope), HttpStatus.Ok),
    )

    .post('/recurring/suggestions/dismiss', zValidator('json', dismissSchema), async (request) => {
      await automation.dismissSuggestion(request.req.valid('json').key);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
