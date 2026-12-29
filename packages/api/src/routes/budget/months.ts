import { MONTH, dataEtag } from '#src/app/data-etag.ts';
import { budgetMonthsQuerySchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { AppContext } from '#src/routes/context.ts';
import { monthReader } from './month-reader.ts';

export const monthsRoutes = ({ repository, today }: AppContext) =>
  new Hono().get(
    '/budgets',
    dataEtag(repository, { sources: MONTH, today }),
    zValidator('query', budgetMonthsQuerySchema),
    async (request) => {
      const { months } = request.req.valid('query');
      const readMonth = await monthReader({ repository, today: today() });
      const budgets = months.map((month) => readMonth(month));
      return request.json(budgets, HttpStatus.Ok);
    },
  );
