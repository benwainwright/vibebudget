import { budgetMonthsQuerySchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { BUDGET_READS } from '#src/budget-month/budget-data.ts';
import { createMonthReader } from '#src/budget-month/month-reader.ts';
import { HttpStatus } from '#src/http-status.ts';
import type { AppContext } from '#src/routes/context.ts';

export const createMonthsRoutes = ({ withData, readToday }: AppContext) =>
  new Hono().get(
    '/budgets',
    withData({ read: BUDGET_READS, addToEtag: readToday }),
    zValidator('query', budgetMonthsQuerySchema),
    async (request) => {
      const { months } = request.req.valid('query');
      const readMonth = await createMonthReader({ data: request.var.data, today: readToday() });
      const budgets = months.map((month) => readMonth(month));
      return request.json(budgets, HttpStatus.Ok);
    },
  );
