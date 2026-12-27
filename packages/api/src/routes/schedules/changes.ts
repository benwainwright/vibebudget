import { isoDateSchema, paymentChangeSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

export const changeParameter = idParameter.extend({ due: isoDateSchema });

export function changeRoutes({ repository }: AppContext) {
  return new Hono()
    .put(
      '/recurring/:id/changes/:due',
      zValidator('param', changeParameter),
      zValidator('json', paymentChangeSchema),
      async (request) => {
        const { id, due } = request.req.valid('param');
        await repository.schedulePayments.changePayment({
          recurringId: id,
          due,
          change: request.req.valid('json'),
        });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    )

    .delete(
      '/recurring/:id/changes/:due',
      zValidator('param', changeParameter),
      async (request) => {
        const { id, due } = request.req.valid('param');
        await repository.schedulePayments.unchangePayment(id, due);
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}
