import { snoozeSchema, targetSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { AppContext } from '#src/routes/context.ts';
import { categoryMonthParameter } from './category-month.ts';

const TARGET_PATH = '/budget/:month/categories/:id/target';

function createTargetPauseRoutes({ withData }: AppContext) {
  return new Hono()
    .delete(
      `${TARGET_PATH}/given-up` as const,
      withData({ write: ['targets'] }),
      zValidator('param', categoryMonthParameter),
      async (request) => {
        const { month, id } = request.req.valid('param');
        await request.var.data.targets.setGivenUp({ month, categoryId: id, amount: 0 });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    )

    .put(
      `${TARGET_PATH}/snooze` as const,
      withData({ write: ['targets'] }),
      zValidator('param', categoryMonthParameter),
      zValidator('json', snoozeSchema),
      async (request) => {
        const { month, id } = request.req.valid('param');
        await request.var.data.targets.snoozeTarget({ month, categoryId: id, snoozed: request.req.valid('json').snoozed });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}

export function createTargetRoutes(context: AppContext) {
  const { withData } = context;
  return new Hono()
    .put(
      TARGET_PATH,
      withData({ write: ['targets'] }),
      zValidator('param', categoryMonthParameter),
      zValidator('json', targetSchema),
      async (request) => {
        const { month, id } = request.req.valid('param');
        return request.json(
          await request.var.data.targets.setTarget({ month, categoryId: id, target: request.req.valid('json') }),
          HttpStatus.Ok,
        );
      },
    )

    .delete(TARGET_PATH, withData({ write: ['targets'] }), zValidator('param', categoryMonthParameter), async (request) => {
      const { month, id } = request.req.valid('param');
      await request.var.data.targets.resetTarget(month, id);
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .route('/', createTargetPauseRoutes(context));
}
