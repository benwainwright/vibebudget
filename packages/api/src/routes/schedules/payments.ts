import { isoDateSchema, toIsoDate } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AppContext, idParam } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

const paymentParam = idParam.extend({ date: isoDateSchema });
const paidBySchema = z.object({ transactionId: z.string().min(1).nullable() });

export function paymentRoutes({ repository, now, automation }: AppContext) {
  return new Hono()
    .get('/recurring/:id/payments/:date/options', zValidator('param', paymentParam), async (c) => {
      const { id, date } = c.req.valid('param');
      return c.json(await repository.schedulePayments.overdueOptions(id, date, toIsoDate(now())), HttpStatus.Ok);
    })

    .post('/recurring/:id/payments/:date', zValidator('param', paymentParam), zValidator('json', paidBySchema), async (c) => {
      const { id, date } = c.req.valid('param');
      await repository.schedulePayments.settlePayment(id, date, toIsoDate(now()), c.req.valid('json').transactionId);
      return c.json({ ok: true }, HttpStatus.Ok);
    })

    .delete('/recurring/:id/payments/:date', zValidator('param', paymentParam), async (c) => {
      const { id, date } = c.req.valid('param');
      await automation.unsettlePayment(id, date);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
