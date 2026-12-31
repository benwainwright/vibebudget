import { reportActivityQuerySchema, reportQuerySchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { AppContext } from '#src/routes/context.ts';

function createSpendingRoutes({ withData }: AppContext) {
  return new Hono()
    .get(
      '/reports/spending',
      withData({ read: ['reports.readSpendingReport'] }),
      zValidator('query', reportQuerySchema),
      async (request) => {
        const { from, to } = request.req.valid('query');
        return request.json(await request.var.data.reports.readSpendingReport(from, to), HttpStatus.Ok);
      },
    )

    .get(
      '/reports/spending/activity',
      withData({ read: ['reports.reportActivity'] }),
      zValidator('query', reportActivityQuerySchema),
      async (request) => request.json(await request.var.data.reports.reportActivity(request.req.valid('query')), HttpStatus.Ok),
    )

    .get('/reports/payees', withData({ read: ['reports.readPayeeReport'] }), zValidator('query', reportQuerySchema), async (request) => {
      const { from, to } = request.req.valid('query');
      return request.json(await request.var.data.reports.readPayeeReport(from, to), HttpStatus.Ok);
    });
}

export function reportRoutes(context: AppContext) {
  return new Hono()
    .route('/', createSpendingRoutes(context))
    .get(
      '/reports/balances',
      context.withData({ read: ['reports.readBalanceReport'] }),
      zValidator('query', reportQuerySchema),
      async (request) => {
        const { from, to } = request.req.valid('query');
        return request.json(await request.var.data.reports.readBalanceReport(from, to), HttpStatus.Ok);
      },
    );
}
