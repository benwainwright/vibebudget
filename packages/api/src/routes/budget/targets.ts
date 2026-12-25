import { snoozeSchema, targetSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '../../http-status.ts';
import type { AppContext } from '../context.ts';
import { categoryMonthParam } from './params.ts';

const TARGET_PATH = '/budget/:month/categories/:id/target';

export function targetRoutes({ repository }: AppContext) {
  return new Hono()
    .put(TARGET_PATH, zValidator('param', categoryMonthParam), zValidator('json', targetSchema), async (c) => {
      const { month, id } = c.req.valid('param');
      return c.json(await repository.targets.setTarget(month, id, c.req.valid('json')), HttpStatus.Ok);
    })

    .delete(TARGET_PATH, zValidator('param', categoryMonthParam), async (c) => {
      const { month, id } = c.req.valid('param');
      await repository.targets.resetTarget(month, id);
      return c.json({ ok: true }, HttpStatus.Ok);
    })

    .put(`${TARGET_PATH}/snooze` as const, zValidator('param', categoryMonthParam), zValidator('json', snoozeSchema), async (c) => {
      const { month, id } = c.req.valid('param');
      await repository.targets.snoozeTarget(month, id, c.req.valid('json').snoozed);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
