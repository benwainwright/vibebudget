import { LEDGER, declareDataEtag } from '#src/app/data-etag.ts';
import { reportActivityQuerySchema, reportQuerySchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { AppContext } from '#src/routes/context.ts';

export function reportRoutes({ repository }: AppContext) {
  return new Hono()
    .get('/reports/spending', declareDataEtag(repository, { sources: LEDGER }), zValidator('query', reportQuerySchema), async (request) => {
      const { from, to } = request.req.valid('query');
      return request.json(await repository.reports.readSpendingReport(from, to), HttpStatus.Ok);
    })

    .get(
      '/reports/spending/activity',
      declareDataEtag(repository, { sources: LEDGER }),
      zValidator('query', reportActivityQuerySchema),
      async (request) => request.json(await repository.reports.reportActivity(request.req.valid('query')), HttpStatus.Ok),
    )

    .get('/reports/payees', declareDataEtag(repository, { sources: LEDGER }), zValidator('query', reportQuerySchema), async (request) => {
      const { from, to } = request.req.valid('query');
      return request.json(await repository.reports.readPayeeReport(from, to), HttpStatus.Ok);
    });
}
