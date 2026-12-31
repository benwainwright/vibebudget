import { isoDateSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

export const paymentParameter = idParameter.extend({ date: isoDateSchema });
export const paidBySchema = z.object({ transactionId: z.string().min(1).nullable() });

function createSettlingRoutes({ withData, automation, readToday }: AppContext) {
  return new Hono()
    .post(
      '/recurring/:id/payments/:date',
      withData({ write: ['schedulePayments'] }),
      zValidator('param', paymentParameter),
      zValidator('json', paidBySchema),
      async (request) => {
        const { id, date } = request.req.valid('param');
        await request.var.data.schedulePayments.settlePayment({
          recurringId: id,
          due: date,
          today: readToday(),
          transactionId: request.req.valid('json').transactionId,
        });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    )

    .delete('/recurring/:id/payments/:date', zValidator('param', paymentParameter), async (request) => {
      const { id, date } = request.req.valid('param');
      await automation.unsettlePayment(id, date);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}

export function createPaymentRoutes(context: AppContext) {
  const { withData, readToday } = context;
  return new Hono()
    .get(
      '/recurring/:id/payments/:date/options',
      withData({ read: ['schedulePayments.listOverdueOptions'], addToEtag: readToday }),
      zValidator('param', paymentParameter),
      async (request) => {
        const { id, date } = request.req.valid('param');
        return request.json(
          await request.var.data.schedulePayments.listOverdueOptions({ recurringId: id, due: date, today: readToday() }),
          HttpStatus.Ok,
        );
      },
    )

    .route('/', createSettlingRoutes(context));
}
