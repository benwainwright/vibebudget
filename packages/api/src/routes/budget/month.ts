import { LEDGER, MONTH, declareDataEtag } from '#src/app/data-etag.ts';
import { assignSchema, formatMoney, getMonthOf, type Minor } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { ChangedElsewhereError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, monthParameter } from '#src/routes/context.ts';
import { categoryMonthParameter } from './category-month.ts';
import { createMonthReader } from './month-reader.ts';

function requireAsSeen({ before, was = before, amount }: { before: Minor; was: Minor | undefined; amount: Minor }): void {
  if (before !== was && before !== amount) {
    throw new ChangedElsewhereError(`It was changed to ${formatMoney({ amount: before })} in the meantime`);
  }
}

export function createMonthRoutes({ repository, readNow: now, readToday: today }: AppContext) {
  return new Hono()
    .get('/budget/:month', declareDataEtag(repository, { sources: MONTH, today }), zValidator('param', monthParameter), async (request) => {
      const { month } = request.req.valid('param');
      const readMonth = await createMonthReader({ repository, today: today() });
      return request.json(readMonth(month), HttpStatus.Ok);
    })

    .put(
      '/budget/:month/categories/:id',
      zValidator('param', categoryMonthParameter),
      zValidator('json', assignSchema),
      async (request) => {
        const { month, id } = request.req.valid('param');
        const { amount, was } = request.req.valid('json');
        const before = await repository.assignments.getAssigned(month, id);
        requireAsSeen({ before, was, amount });
        const assignment = await repository.assignments.assign({ month, categoryId: id, amount });
        await repository.targets.giveBackAdded({ month, categoryId: id, amount: amount - before });
        await repository.history.recordBudgetMove({ month, how: 'assign', sides: [[id, amount - before]], now: now() });
        return request.json(assignment, HttpStatus.Ok);
      },
    )
    .route('/', createActivityRoutes({ repository, readToday: today }));
}

function createActivityRoutes({ repository, readToday: today }: Pick<AppContext, 'repository' | 'readToday'>) {
  return new Hono().get(
    '/budget/:month/categories/:id/activity',
    declareDataEtag(repository, {
      sources: [...LEDGER, 'categories', 'withdrawal_categories', 'assignments'],
      today: () => getMonthOf(today()),
    }),
    zValidator('param', categoryMonthParameter),
    async (request) => {
      const { month, id } = request.req.valid('param');
      return request.json(await repository.budget.listCategoryActivity({ month, categoryId: id, today: today() }), HttpStatus.Ok);
    },
  );
}
