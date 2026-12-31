import { assignSchema, getMonthOf } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { BUDGET_READS } from '#src/budget-month/budget-data.ts';
import { createMonthReader } from '#src/budget-month/month-reader.ts';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, monthParameter } from '#src/routes/context.ts';
import { categoryMonthParameter } from './category-month.ts';

export function createMonthRoutes({ withData, readNow: now, readToday: today }: AppContext) {
  return new Hono()
    .get('/budget/:month', withData({ read: BUDGET_READS, addToEtag: today }), zValidator('param', monthParameter), async (request) => {
      const { month } = request.req.valid('param');
      const readMonth = await createMonthReader({ data: request.var.data, today: today() });
      return request.json(readMonth(month), HttpStatus.Ok);
    })

    .put(
      '/budget/:month/categories/:id',
      withData({ write: ['budgetMoves'] }),
      zValidator('param', categoryMonthParameter),
      zValidator('json', assignSchema),
      async (request) => {
        const { month, id: categoryId } = request.req.valid('param');
        const { amount, was } = request.req.valid('json');
        const assignment = await request.var.data.budgetMoves.assignAmount({ month, categoryId, amount, was, now: now() });
        return request.json(assignment, HttpStatus.Ok);
      },
    )
    .route('/', createActivityRoutes({ withData, readToday: today }));
}

function createActivityRoutes({ withData, readToday: today }: Pick<AppContext, 'withData' | 'readToday'>) {
  return new Hono().get(
    '/budget/:month/categories/:id/activity',
    withData({ read: ['budget.listCategoryActivity'], addToEtag: () => getMonthOf(today()) }),
    zValidator('param', categoryMonthParameter),
    async (request) => {
      const { month, id } = request.req.valid('param');
      return request.json(await request.var.data.budget.listCategoryActivity({ month, categoryId: id, today: today() }), HttpStatus.Ok);
    },
  );
}
