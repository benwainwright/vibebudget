import { isoDateSchema, paymentChangeSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

export const changeParameter = idParameter.extend({ due: isoDateSchema });

export function changeRoutes({ withData }: AppContext) {
  return new Hono()
    .put(
      '/recurring/:id/changes/:due',
      withData({ write: ['schedulePayments'] }),
      zValidator('param', changeParameter),
      zValidator('json', paymentChangeSchema),
      async (request) => {
        const { id, due } = request.req.valid('param');
        await request.var.data.schedulePayments.changePayment({ recurringId: id, due, change: request.req.valid('json') });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    )

    .delete(
      '/recurring/:id/changes/:due',
      withData({ write: ['schedulePayments'] }),
      zValidator('param', changeParameter),
      async (request) => {
        const { id, due } = request.req.valid('param');
        await request.var.data.schedulePayments.unchangePayment(id, due);
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}
