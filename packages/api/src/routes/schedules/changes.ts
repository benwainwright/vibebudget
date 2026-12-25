import { isoDateSchema, paymentChangeSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParam } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

const changeParam = idParam.extend({ due: isoDateSchema });

export function changeRoutes({ repository }: AppContext) {
  return new Hono()
    .put('/recurring/:id/changes/:due', zValidator('param', changeParam), zValidator('json', paymentChangeSchema), async (c) => {
      const { id, due } = c.req.valid('param');
      await repository.schedulePayments.changePayment(id, due, c.req.valid('json'));
      return c.json({ ok: true }, HttpStatus.Ok);
    })

    .delete('/recurring/:id/changes/:due', zValidator('param', changeParam), async (c) => {
      const { id, due } = c.req.valid('param');
      await repository.schedulePayments.unchangePayment(id, due);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
