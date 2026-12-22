import {
  isoDateSchema,
  paymentChangeSchema,
  recurringSchema,
  reorderSchema,
  toIsoDate,
  upcomingPayments,
  upcomingQuerySchema,
  updateRecurringSchema,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AppContext, idParam } from './context.ts';

/** One payment of a schedule, by the date it was due. */
const paymentParam = idParam.extend({ date: isoDateSchema });
/** One payment of a schedule, by the date the schedule gives it, whenever it's now expected. */
const changeParam = idParam.extend({ due: isoDateSchema });

/** Scheduled transactions. */
export function schedulesRoutes({ repository, now, automation }: AppContext) {
  const recurringSummary = async (recurringId: string) =>
    (await automation.recurringSummaries(toIsoDate(now()))).find((summary) => summary.id === recurringId);

  return (
    new Hono()
      .get('/recurring', async (c) => c.json(await automation.recurringSummaries(toIsoDate(now())), 200))

      /** Scheduled payments due between two days and not yet seen, and, when that takes in today, ones that are overdue. */
      .get('/recurring/upcoming', zValidator('query', upcomingQuerySchema), async (c) => {
        const [recurring, matches] = await Promise.all([repository.listRecurring(), repository.recurringMatches()]);
        return c.json(upcomingPayments(recurring, matches, toIsoDate(now()), c.req.valid('query')), 200);
      })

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
        await automation.relink(created.id);
        return c.json(await recurringSummary(created.id), 201);
      })

      .put('/recurring/order', zValidator('json', reorderSchema), async (c) => {
        await repository.reorderRecurring(c.req.valid('json').ids);
        return c.json(await automation.recurringSummaries(toIsoDate(now())), 200);
      })

      .patch('/recurring/:id', zValidator('param', idParam), zValidator('json', updateRecurringSchema), async (c) => {
        const { id } = c.req.valid('param');
        const changes = c.req.valid('json');
        await repository.updateRecurring(id, changes);
        if (changes.query || changes.categoryId) await automation.relink(id);
        return c.json(await recurringSummary(id), 200);
      })

      /** The transactions an overdue payment could be, likeliest first. */
      .get('/recurring/:id/payments/:date/options', zValidator('param', paymentParam), async (c) => {
        const { id, date } = c.req.valid('param');
        return c.json(await repository.overdueOptions(id, date, toIsoDate(now())), 200);
      })

      /** Settles an overdue payment with the transaction that paid it, or with null dismisses it. */
      .post(
        '/recurring/:id/payments/:date',
        zValidator('param', paymentParam),
        zValidator('json', z.object({ transactionId: z.string().min(1).nullable() })),
        async (c) => {
          const { id, date } = c.req.valid('param');
          await repository.settlePayment(id, date, toIsoDate(now()), c.req.valid('json').transactionId);
          return c.json({ ok: true }, 200);
        },
      )

      /** Takes back matching or dismissing a payment. */
      .delete('/recurring/:id/payments/:date', zValidator('param', paymentParam), async (c) => {
        const { id, date } = c.req.valid('param');
        await automation.unsettlePayment(id, date);
        return c.json({ ok: true }, 200);
      })

      /** Changes one payment's date, amount or split, leaving the rest of the schedule as it is. */
      .put('/recurring/:id/changes/:due', zValidator('param', changeParam), zValidator('json', paymentChangeSchema), async (c) => {
        const { id, due } = c.req.valid('param');
        await repository.changePayment(id, due, c.req.valid('json'));
        return c.json({ ok: true }, 200);
      })

      /** Puts a changed payment back to what the schedule says. */
      .delete('/recurring/:id/changes/:due', zValidator('param', changeParam), async (c) => {
        const { id, due } = c.req.valid('param');
        await repository.unchangePayment(id, due);
        return c.json({ ok: true }, 200);
      })

      .delete('/recurring/:id', zValidator('param', idParam), async (c) => {
        await repository.deleteRecurring(c.req.valid('param').id);
        return c.json({ ok: true }, 200);
      })
  );
}
