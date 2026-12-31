import {
  isoDateSchema,
  paymentChangeSchema,
  recurringSchema,
  reorderSchema,
  listUpcomingPayments,
  upcomingQuerySchema,
  updateRecurringSchema,
  hasText,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { NAME_READS } from '#src/automation/names.ts';
import { PAYMENTS } from '#src/data/read-sources.ts';
import { HttpStatus } from '#src/http-status.ts';

const MAX_CHANGED_PAYMENTS = 500;

export const newRecurringSchema = recurringSchema.safeExtend({
  before: idParameter.shape.id.nullable().default(null),
  changes: z
    .array(paymentChangeSchema.safeExtend({ due: isoDateSchema }))
    .max(MAX_CHANGED_PAYMENTS)
    .default([]),
  dismissed: isoDateSchema.nullable().default(null),
});

const listSummaries = ({ automation, readToday }: AppContext) => automation.summariseRecurring(readToday());

export function createSeriesRoutes(context: AppContext) {
  const { withData, readToday } = context;
  return new Hono()
    .get(
      '/recurring',
      withData({ read: NAME_READS, sources: [...PAYMENTS, 'dismissedScheduleSuggestions'], addToEtag: readToday }),
      async (request) => request.json(await listSummaries(context), HttpStatus.Ok),
    )

    .get(
      '/recurring/upcoming',
      withData({ read: ['schedules.listRecurring', 'schedules.listRecurringMatches'], addToEtag: readToday }),
      zValidator('query', upcomingQuerySchema),
      async (request) => {
        const { schedules } = request.var.data;
        const [recurring, matches] = await Promise.all([schedules.listRecurring(), schedules.listRecurringMatches()]);
        return request.json(listUpcomingPayments({ recurring, matches, today: readToday(), ...request.req.valid('query') }), HttpStatus.Ok);
      },
    )

    .put('/recurring/order', withData({ write: ['schedules'] }), zValidator('json', reorderSchema), async (request) => {
      await request.var.data.schedules.reorderRecurring(request.req.valid('json').ids);
      return request.json(await listSummaries(context), HttpStatus.Ok);
    })

    .delete('/recurring/:id', withData({ write: ['schedules'] }), zValidator('param', idParameter), async (request) => {
      await request.var.data.schedules.deleteRecurring(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}

export function createSeriesEditRoutes(context: AppContext) {
  const { withData, automation, readToday } = context;
  const buildSummary = async (recurringId: string) => {
    const summariesOfResult = await listSummaries(context);
    return summariesOfResult.find((summary) => summary.id === recurringId);
  };
  return new Hono()
    .post('/recurring', withData({ write: ['schedules'] }), zValidator('json', newRecurringSchema), async (request) => {
      const { before, changes, dismissed, ...input } = request.req.valid('json');
      const created = await request.var.data.schedules.createWithPayments({ input, before, changes, dismissed, today: readToday() });
      await automation.relink(created.id);
      return request.json(await buildSummary(created.id), HttpStatus.Created);
    })

    .patch(
      '/recurring/:id',
      withData({ write: ['schedules'] }),
      zValidator('param', idParameter),
      zValidator('json', updateRecurringSchema),
      async (request) => {
        const { id } = request.req.valid('param');
        const changes = request.req.valid('json');
        await request.var.data.schedules.updateRecurring(id, changes);
        if (hasText(changes.query) || hasText(changes.categoryId)) {
          await automation.relink(id);
        }
        return request.json(await buildSummary(id), HttpStatus.Ok);
      },
    );
}
