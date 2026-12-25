import { isoDateSchema, toIsoDate } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AppContext, idParameter } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

const paymentParameter = idParameter.extend({ date: isoDateSchema });
const paidBySchema = z.object({ transactionId: z.string().min(1).nullable() });

export function paymentRoutes({ repository, now, automation }: AppContext) {
  return new Hono()
    .get('/recurring/:id/payments/:date/options', zValidator('param', paymentParameter), async (request) => {
      const { id, date } = request.req.valid('param');
      return request.json(
        await repository.schedulePayments.overdueOptions({ recurringId: id, due: date, today: toIsoDate(now()) }),
        HttpStatus.Ok,
      );
    })

    .post('/recurring/:id/payments/:date', zValidator('param', paymentParameter), zValidator('json', paidBySchema), async (request) => {
      const { id, date } = request.req.valid('param');
      await repository.schedulePayments.settlePayment({
        recurringId: id,
        due: date,
        today: toIsoDate(now()),
        transactionId: request.req.valid('json').transactionId,
      });
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .delete('/recurring/:id/payments/:date', zValidator('param', paymentParameter), async (request) => {
      const { id, date } = request.req.valid('param');
      await automation.unsettlePayment(id, date);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
