import { recurringSchema, reorderSchema, toIsoDate, upcomingPayments, upcomingQuerySchema, updateRecurringSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParam } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

const summariesOf = ({ automation, now }: AppContext) => automation.recurringSummaries(toIsoDate(now()));

/** Schedules themselves, with what has matched each and when it's next due. */
export function seriesRoutes(context: AppContext) {
  const { repository, now } = context;
  return (
    new Hono()
      .get('/recurring', async (c) => c.json(await summariesOf(context), HttpStatus.Ok))

      /** Scheduled payments due between two days and not yet seen, and, when that takes in today, ones that are overdue. */
      .get('/recurring/upcoming', zValidator('query', upcomingQuerySchema), async (c) => {
        const [recurring, matches] = await Promise.all([repository.schedules.listRecurring(), repository.schedules.recurringMatches()]);
        return c.json(upcomingPayments(recurring, matches, toIsoDate(now()), c.req.valid('query')), HttpStatus.Ok);
      })

      .put('/recurring/order', zValidator('json', reorderSchema), async (c) => {
        await repository.schedules.reorderRecurring(c.req.valid('json').ids);
        return c.json(await summariesOf(context), HttpStatus.Ok);
      })

      .delete('/recurring/:id', zValidator('param', idParam), async (c) => {
        await repository.schedules.deleteRecurring(c.req.valid('param').id);
        return c.json({ ok: true }, HttpStatus.Ok);
      })
  );
}

/** Making and changing schedules, which looks for the transactions they match. */
export function seriesEditRoutes(context: AppContext) {
  const { repository, automation } = context;
  const summaryOf = async (recurringId: string) => (await summariesOf(context)).find((summary) => summary.id === recurringId);
  return new Hono()
    .post('/recurring', zValidator('json', recurringSchema), async (c) => {
      const created = await repository.schedules.createRecurring(c.req.valid('json'));
      await automation.relink(created.id);
      return c.json(await summaryOf(created.id), HttpStatus.Created);
    })

    .patch('/recurring/:id', zValidator('param', idParam), zValidator('json', updateRecurringSchema), async (c) => {
      const { id } = c.req.valid('param');
      const changes = c.req.valid('json');
      await repository.schedules.updateRecurring(id, changes);
      if (changes.query || changes.categoryId) await automation.relink(id);
      return c.json(await summaryOf(id), HttpStatus.Ok);
    });
}
