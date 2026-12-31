import { moveMoneySchema, resetSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, monthParameter } from '#src/routes/context.ts';

const MOVES_DATA = { write: ['budgetMoves'] } as const;

const readTimes = ({ readNow, readToday }: AppContext) => ({ today: readToday(), now: readNow() });

function createWholeResetRoutes(context: AppContext) {
  const { withData } = context;
  return new Hono()
    .post('/budget/:month/reset', withData(MOVES_DATA), zValidator('param', monthParameter), async (request) => {
      await request.var.data.budgetMoves.resetAssigned({ ...request.req.valid('param'), ...readTimes(context) });
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/budget/:month/reset-onwards', withData(MOVES_DATA), zValidator('param', monthParameter), async (request) => {
      await request.var.data.budgetMoves.resetOnwards({ ...request.req.valid('param'), ...readTimes(context) });
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}

function createChosenResetRoutes(context: AppContext) {
  const { withData } = context;
  return new Hono()
    .post(
      '/budget/:month/reset-available',
      withData(MOVES_DATA),
      zValidator('param', monthParameter),
      zValidator('json', resetSchema),
      async (request) => {
        const chosen = { ...request.req.valid('param'), ...request.req.valid('json') };
        await request.var.data.budgetMoves.resetAvailable({ ...chosen, ...readTimes(context) });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    )

    .post(
      '/budget/:month/reset-overfunded',
      withData(MOVES_DATA),
      zValidator('param', monthParameter),
      zValidator('json', resetSchema),
      async (request) => {
        const chosen = { ...request.req.valid('param'), ...request.req.valid('json') };
        await request.var.data.budgetMoves.resetOverfunded({ ...chosen, ...readTimes(context) });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}

export function moveRoutes(context: AppContext) {
  return new Hono()
    .route('/', createWholeResetRoutes(context))
    .route('/', createChosenResetRoutes(context))

    .post(
      '/budget/:month/move',
      context.withData(MOVES_DATA),
      zValidator('param', monthParameter),
      zValidator('json', moveMoneySchema),
      async (request) => {
        const { month } = request.req.valid('param');
        await request.var.data.budgetMoves.moveMoney({ month, move: request.req.valid('json'), ...readTimes(context) });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}
