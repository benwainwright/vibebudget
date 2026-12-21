import { recurringSchema, reorderSchema, toIsoDate, updateRecurringSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AppContext, idParam } from './context.ts';

/** Scheduled transactions. */
export function schedulesRoutes({ repository, now, automation }: AppContext) {
  const recurringSummary = async (recurringId: string) =>
    (await automation.recurringSummaries()).find((summary) => summary.id === recurringId);

  return (
    new Hono()
      .get('/recurring', async (c) => c.json(await automation.recurringSummaries(), 200))

      /** Payments that repeat but have no schedule yet, newest first. */
      .get('/recurring/suggestions', zValidator('query', z.object({ scope: z.enum(['recent', 'all']).optional() })), async (c) =>
        c.json(await automation.suggestions(toIsoDate(now()), c.req.valid('query').scope), 200),
      )

      /** Stops suggesting a schedule for a pattern. */
      .post('/recurring/suggestions/dismiss', zValidator('json', z.object({ key: z.string().min(1).max(500) })), async (c) => {
        await automation.dismissSuggestion(c.req.valid('json').key);
        return c.json({ ok: true }, 200);
      })

      .post('/recurring', zValidator('json', recurringSchema), async (c) => {
        const created = await repository.createRecurring(c.req.valid('json'));
        await Promise.all([automation.relink(created.id), automation.forgetSuggestions()]);
        return c.json(await recurringSummary(created.id), 201);
      })

      .put('/recurring/order', zValidator('json', reorderSchema), async (c) => {
        await repository.reorderRecurring(c.req.valid('json').ids);
        return c.json(await automation.recurringSummaries(), 200);
      })

      .patch('/recurring/:id', zValidator('param', idParam), zValidator('json', updateRecurringSchema), async (c) => {
        const { id } = c.req.valid('param');
        const changes = c.req.valid('json');
        await repository.updateRecurring(id, changes);
        if (changes.query || changes.categoryId) await automation.relink(id);
        await automation.forgetSuggestions();
        return c.json(await recurringSummary(id), 200);
      })

      .delete('/recurring/:id', zValidator('param', idParam), async (c) => {
        await repository.deleteRecurring(c.req.valid('param').id);
        await automation.forgetSuggestions();
        return c.json({ ok: true }, 200);
      })
  );
}
