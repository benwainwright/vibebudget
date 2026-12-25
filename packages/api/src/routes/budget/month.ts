import { assignSchema, computeBudget, monthOf, payPeriod, toIsoDate, withScheduled, type IsoDate, type Month } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '../../http-status.ts';
import type { Repository } from '../../repository/index.ts';
import { type AppContext, monthParam } from '../context.ts';
import { readBudgetData } from './budget-data.ts';
import { categoryMonthParam } from './params.ts';

async function readMonth(repository: Repository, month: Month, today: IsoDate) {
  const { input, recurring, matches } = await readBudgetData(repository, today);
  const budget = computeBudget(input, month, monthOf(today));
  return withScheduled(budget, recurring, matches, today, payPeriod(recurring, today));
}

/** A month of the budget, and what's assigned to and spent from its categories. */
export function monthRoutes({ repository, now }: AppContext) {
  return new Hono()
    .get('/budget/:month', zValidator('param', monthParam), async (c) =>
      c.json(await readMonth(repository, c.req.valid('param').month, toIsoDate(now())), HttpStatus.Ok),
    )

    .put('/budget/:month/categories/:id', zValidator('param', categoryMonthParam), zValidator('json', assignSchema), async (c) => {
      const { month, id } = c.req.valid('param');
      const { amount } = c.req.valid('json');
      const before = await repository.assignments.getAssigned(month, id);
      const assignment = await repository.assignments.assign(month, id, amount);
      await repository.history.recordBudgetMove(month, 'assign', [[id, amount - before]], now());
      return c.json(assignment, HttpStatus.Ok);
    })

    .get('/budget/:month/categories/:id/activity', zValidator('param', categoryMonthParam), async (c) => {
      const { month, id } = c.req.valid('param');
      return c.json(await repository.budget.categoryActivity(month, id, toIsoDate(now())), HttpStatus.Ok);
    });
}
