import { PAYMENTS, declareDataEtag } from '#src/app/data-etag.ts';
import { recurringSchema, reorderSchema, listUpcomingPayments, upcomingQuerySchema, updateRecurringSchema, hasText } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

const listSummaries = ({ automation, readToday }: AppContext) => automation.summariseRecurring(readToday());

export function createSeriesRoutes(context: AppContext) {
  const { repository, readToday } = context;
  return new Hono()
    .get('/recurring', declareDataEtag(repository, { sources: PAYMENTS, today: readToday }), async (request) =>
      request.json(await listSummaries(context), HttpStatus.Ok),
    )

    .get(
      '/recurring/upcoming',
      declareDataEtag(repository, { sources: PAYMENTS, today: readToday }),
      zValidator('query', upcomingQuerySchema),
      async (request) => {
        const [recurring, matches] = await Promise.all([repository.schedules.listRecurring(), repository.schedules.listRecurringMatches()]);
        return request.json(listUpcomingPayments({ recurring, matches, today: readToday(), ...request.req.valid('query') }), HttpStatus.Ok);
      },
    )

    .put('/recurring/order', zValidator('json', reorderSchema), async (request) => {
      await repository.schedules.reorderRecurring(request.req.valid('json').ids);
      return request.json(await listSummaries(context), HttpStatus.Ok);
    })

    .delete('/recurring/:id', zValidator('param', idParameter), async (request) => {
      await repository.schedules.deleteRecurring(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}

export function createSeriesEditRoutes(context: AppContext) {
  const { repository, automation } = context;
  const buildSummary = async (recurringId: string) => {
    const summariesOfResult = await listSummaries(context);
    return summariesOfResult.find((summary) => summary.id === recurringId);
  };
  return new Hono()
    .post('/recurring', zValidator('json', recurringSchema), async (request) => {
      const created = await repository.schedules.createRecurring(request.req.valid('json'));
      await automation.relink(created.id);
      return request.json(await buildSummary(created.id), HttpStatus.Created);
    })

    .patch('/recurring/:id', zValidator('param', idParameter), zValidator('json', updateRecurringSchema), async (request) => {
      const { id } = request.req.valid('param');
      const changes = request.req.valid('json');
      await repository.schedules.updateRecurring(id, changes);
      if (hasText(changes.query) || hasText(changes.categoryId)) {
        await automation.relink(id);
      }
      return request.json(await buildSummary(id), HttpStatus.Ok);
    });
}
