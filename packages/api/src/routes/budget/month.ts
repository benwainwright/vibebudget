import { assignSchema, formatMoney, getMonthOf, type Minor } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { ChangedElsewhereError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, monthParameter } from '#src/routes/context.ts';
import { categoryMonthParameter } from './category-month.ts';
import { BUDGET_READS } from './budget-data.ts';
import { createMonthReader } from './month-reader.ts';

function requireAsSeen({ before, was = before, amount }: { before: Minor; was: Minor | undefined; amount: Minor }): void {
  if (before !== was && before !== amount) {
    throw new ChangedElsewhereError(`It was changed to ${formatMoney({ amount: before })} in the meantime`);
  }
}

export function createMonthRoutes({ withData, readNow: now, readToday: today }: AppContext) {
  return new Hono()
    .get('/budget/:month', withData({ read: BUDGET_READS, addToEtag: today }), zValidator('param', monthParameter), async (request) => {
      const { month } = request.req.valid('param');
      const readMonth = await createMonthReader({ data: request.var.data, today: today() });
      return request.json(readMonth(month), HttpStatus.Ok);
    })

    .put(
      '/budget/:month/categories/:id',
      withData({ write: ['assignments', 'targets', 'history'] }),
      zValidator('param', categoryMonthParameter),
      zValidator('json', assignSchema),
      async (request) => {
        const { month, id } = request.req.valid('param');
        const { amount, was } = request.req.valid('json');
        const { assignments, targets, history } = request.var.data;
        const before = await assignments.getAssigned(month, id);
        requireAsSeen({ before, was, amount });
        const assignment = await assignments.assign({ month, categoryId: id, amount });
        await targets.giveBackAdded({ month, categoryId: id, amount: amount - before });
        await history.recordBudgetMove({ month, how: 'assign', sides: [[id, amount - before]], now: now() });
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
