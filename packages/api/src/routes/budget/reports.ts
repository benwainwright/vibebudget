import { reportActivityQuerySchema, reportQuerySchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '../../http-status.ts';
import type { AppContext } from '../context.ts';

/** Where money went. */
export function reportRoutes({ repository }: AppContext) {
  return (
    new Hono()
      .get('/reports/spending', zValidator('query', reportQuerySchema), async (c) => {
        const { from, to } = c.req.valid('query');
        return c.json(await repository.reports.spendingReport(from, to), HttpStatus.Ok);
      })

      /** The transactions behind amounts in the spending report, newest first. */
      .get('/reports/spending/activity', zValidator('query', reportActivityQuerySchema), async (c) =>
        c.json(await repository.reports.reportActivity(c.req.valid('query')), HttpStatus.Ok),
      )

      /** What went to each payee, the most first. */
      .get('/reports/payees', zValidator('query', reportQuerySchema), async (c) => {
        const { from, to } = c.req.valid('query');
        return c.json(await repository.reports.payeeReport(from, to), HttpStatus.Ok);
      })
  );
}
