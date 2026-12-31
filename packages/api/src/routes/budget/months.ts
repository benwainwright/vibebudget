import { MONTH, declareDataEtag } from '#src/app/data-etag.ts';
import { budgetMonthsQuerySchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { AppContext } from '#src/routes/context.ts';
import { createMonthReader } from './month-reader.ts';

export const createMonthsRoutes = ({ repository, readToday: today }: AppContext) =>
  new Hono().get(
    '/budgets',
    declareDataEtag(repository, { sources: MONTH, today }),
    zValidator('query', budgetMonthsQuerySchema),
    async (request) => {
      const { months } = request.req.valid('query');
      const readMonth = await createMonthReader({ repository, today: today() });
      const budgets = months.map((month) => readMonth(month));
      return request.json(budgets, HttpStatus.Ok);
    },
  );
