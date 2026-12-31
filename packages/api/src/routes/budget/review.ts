import { getMonthOf, reviewChangesSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { AppContext } from '#src/routes/context.ts';

export function createReviewRoutes({ withData, readNow: now, readToday: today }: AppContext) {
  return new Hono()
    .get('/review', withData({ read: ['reviews.readReview'], addToEtag: () => getMonthOf(today()) }), async (request) =>
      request.json(await request.var.data.reviews.readReview(today()), HttpStatus.Ok),
    )

    .post('/review/preview', withData({ read: ['reviews.previewReview'] }), zValidator('json', reviewChangesSchema), async (request) =>
      request.json(await request.var.data.reviews.previewReview(request.req.valid('json'), today()), HttpStatus.Ok),
    )

    .post('/review', withData({ write: ['reviews'] }), zValidator('json', reviewChangesSchema), async (request) => {
      await request.var.data.reviews.saveReview({ input: request.req.valid('json'), today: today(), now: now() });
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
