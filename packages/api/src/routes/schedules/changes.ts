import { isoDateSchema, paymentChangeSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParam } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

/** One payment of a schedule, by the date the schedule gives it, whenever it's now expected. */
const changeParam = idParam.extend({ due: isoDateSchema });

/** Changing one payment without changing its schedule. */
export function changeRoutes({ repository }: AppContext) {
  return (
    new Hono()
      /** Changes one payment's date, amount or split, leaving the rest of the schedule as it is. */
      .put('/recurring/:id/changes/:due', zValidator('param', changeParam), zValidator('json', paymentChangeSchema), async (c) => {
        const { id, due } = c.req.valid('param');
        await repository.schedulePayments.changePayment(id, due, c.req.valid('json'));
        return c.json({ ok: true }, HttpStatus.Ok);
      })

      /** Puts a changed payment back to what the schedule says. */
      .delete('/recurring/:id/changes/:due', zValidator('param', changeParam), async (c) => {
        const { id, due } = c.req.valid('param');
        await repository.schedulePayments.unchangePayment(id, due);
        return c.json({ ok: true }, HttpStatus.Ok);
      })
  );
}
