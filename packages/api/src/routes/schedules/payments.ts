import { PAYMENTS, declareDataEtag } from '#src/app/data-etag.ts';
import { isoDateSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

export const paymentParameter = idParameter.extend({ date: isoDateSchema });
export const paidBySchema = z.object({ transactionId: z.string().min(1).nullable() });

export function createPaymentRoutes({ repository, readToday: today, automation }: AppContext) {
  return new Hono()
    .get(
      '/recurring/:id/payments/:date/options',
      declareDataEtag(repository, { sources: PAYMENTS, today }),
      zValidator('param', paymentParameter),
      async (request) => {
        const { id, date } = request.req.valid('param');
        return request.json(
          await repository.schedulePayments.listOverdueOptions({ recurringId: id, due: date, today: today() }),
          HttpStatus.Ok,
        );
      },
    )

    .post('/recurring/:id/payments/:date', zValidator('param', paymentParameter), zValidator('json', paidBySchema), async (request) => {
      const { id, date } = request.req.valid('param');
      await repository.schedulePayments.settlePayment({
        recurringId: id,
        due: date,
        today: today(),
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
