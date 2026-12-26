import { assignSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, monthParameter } from '#src/routes/context.ts';
import { categoryMonthParameter } from './category-month.ts';
import { monthReader } from './month-reader.ts';

export function monthRoutes({ repository, now, today }: AppContext) {
  return new Hono()
    .get('/budget/:month', zValidator('param', monthParameter), async (request) => {
      const { month } = request.req.valid('param');
      const readMonth = await monthReader({ repository, today: today() });
      return request.json(readMonth(month), HttpStatus.Ok);
    })

    .put(
      '/budget/:month/categories/:id',
      zValidator('param', categoryMonthParameter),
      zValidator('json', assignSchema),
      async (request) => {
        const { month, id } = request.req.valid('param');
        const { amount } = request.req.valid('json');
        const before = await repository.assignments.getAssigned(month, id);
        const assignment = await repository.assignments.assign({ month, categoryId: id, amount });
        await repository.targets.giveBackAdded({ month, categoryId: id, amount: amount - before });
        await repository.history.recordBudgetMove({ month, how: 'assign', sides: [[id, amount - before]], now: now() });
        return request.json(assignment, HttpStatus.Ok);
      },
    )

    .get('/budget/:month/categories/:id/activity', zValidator('param', categoryMonthParameter), async (request) => {
      const { month, id } = request.req.valid('param');
      return request.json(await repository.budget.categoryActivity({ month, categoryId: id, today: today() }), HttpStatus.Ok);
    });
}
