import { PAYMENTS, dataEtag } from '#src/app/data-etag.ts';
import { recurringSchema, reorderSchema, upcomingPayments, upcomingQuerySchema, updateRecurringSchema, hasText } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

const summariesOf = ({ automation, today }: AppContext) => automation.recurringSummaries(today());

export function seriesRoutes(context: AppContext) {
  const { repository, today } = context;
  return new Hono()
    .get('/recurring', dataEtag(repository, { sources: PAYMENTS, today }), async (request) =>
      request.json(await summariesOf(context), HttpStatus.Ok),
    )

    .get(
      '/recurring/upcoming',
      dataEtag(repository, { sources: PAYMENTS, today }),
      zValidator('query', upcomingQuerySchema),
      async (request) => {
        const [recurring, matches] = await Promise.all([repository.schedules.listRecurring(), repository.schedules.recurringMatches()]);
        return request.json(upcomingPayments({ recurring, matches, today: today(), ...request.req.valid('query') }), HttpStatus.Ok);
      },
    )

    .put('/recurring/order', zValidator('json', reorderSchema), async (request) => {
      await repository.schedules.reorderRecurring(request.req.valid('json').ids);
      return request.json(await summariesOf(context), HttpStatus.Ok);
    })

    .delete('/recurring/:id', zValidator('param', idParameter), async (request) => {
      await repository.schedules.deleteRecurring(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}

export function seriesEditRoutes(context: AppContext) {
  const { repository, automation } = context;
  const summaryOf = async (recurringId: string) => {
    const summariesOfResult = await summariesOf(context);
    return summariesOfResult.find((summary) => summary.id === recurringId);
  };
  return new Hono()
    .post('/recurring', zValidator('json', recurringSchema), async (request) => {
      const created = await repository.schedules.createRecurring(request.req.valid('json'));
      await automation.relink(created.id);
      return request.json(await summaryOf(created.id), HttpStatus.Created);
    })

    .patch('/recurring/:id', zValidator('param', idParameter), zValidator('json', updateRecurringSchema), async (request) => {
      const { id } = request.req.valid('param');
      const changes = request.req.valid('json');
      await repository.schedules.updateRecurring(id, changes);
      if (hasText(changes.query) || hasText(changes.categoryId)) {
        await automation.relink(id);
      }
      return request.json(await summaryOf(id), HttpStatus.Ok);
    });
}
