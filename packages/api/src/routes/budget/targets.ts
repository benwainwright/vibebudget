import { snoozeSchema, targetSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { AppContext } from '#src/routes/context.ts';
import { categoryMonthParameter } from './category-month.ts';

const TARGET_PATH = '/budget/:month/categories/:id/target';

export function targetRoutes({ repository }: AppContext) {
  return new Hono()
    .put(
      TARGET_PATH,
      zValidator('param', categoryMonthParameter),
      zValidator('json', targetSchema),
      async (request) => {
        const { month, id } = request.req.valid('param');
        return request.json(
          await repository.targets.setTarget({
            month,
            categoryId: id,
            target: request.req.valid('json'),
          }),
          HttpStatus.Ok,
        );
      },
    )

    .delete(TARGET_PATH, zValidator('param', categoryMonthParameter), async (request) => {
      const { month, id } = request.req.valid('param');
      await repository.targets.resetTarget(month, id);
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .delete(
      `${TARGET_PATH}/given-up` as const,
      zValidator('param', categoryMonthParameter),
      async (request) => {
        const { month, id } = request.req.valid('param');
        await repository.targets.setGivenUp({ month, categoryId: id, amount: 0 });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    )

    .put(
      `${TARGET_PATH}/snooze` as const,
      zValidator('param', categoryMonthParameter),
      zValidator('json', snoozeSchema),
      async (request) => {
        const { month, id } = request.req.valid('param');
        await repository.targets.snoozeTarget({
          month,
          categoryId: id,
          snoozed: request.req.valid('json').snoozed,
        });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}
