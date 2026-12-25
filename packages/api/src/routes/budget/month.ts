import { assignSchema, computeBudget, monthOf, payPeriod, toIsoDate, withScheduled, type IsoDate, type Month } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '../../http-status.ts';
import type { Repository } from '../../repository/index.ts';
import { type AppContext, monthParameter } from '../context.ts';
import { readBudgetData } from './budget-data.ts';
import { categoryMonthParameter } from './params.ts';

async function readMonth({ repository, month, today }: { repository: Repository; month: Month; today: IsoDate }) {
  const { input, recurring, matches } = await readBudgetData(repository, today);
  const budget = computeBudget({ input, month, current: monthOf(today) });
  return withScheduled({ budget, recurring, matches, today, period: payPeriod(recurring, today) });
}

export function monthRoutes({ repository, now }: AppContext) {
  return new Hono()
    .get('/budget/:month', zValidator('param', monthParameter), async (request) =>
      request.json(await readMonth({ repository, month: request.req.valid('param').month, today: toIsoDate(now()) }), HttpStatus.Ok),
    )

    .put(
      '/budget/:month/categories/:id',
      zValidator('param', categoryMonthParameter),
      zValidator('json', assignSchema),
      async (request) => {
        const { month, id } = request.req.valid('param');
        const { amount } = request.req.valid('json');
        const before = await repository.assignments.getAssigned(month, id);
        const assignment = await repository.assignments.assign({ month, categoryId: id, amount });
        await repository.history.recordBudgetMove({ month, how: 'assign', sides: [[id, amount - before]], now: now() });
        return request.json(assignment, HttpStatus.Ok);
      },
    )

    .get('/budget/:month/categories/:id/activity', zValidator('param', categoryMonthParameter), async (request) => {
      const { month, id } = request.req.valid('param');
      return request.json(await repository.budget.categoryActivity({ month, categoryId: id, today: toIsoDate(now()) }), HttpStatus.Ok);
    });
}
