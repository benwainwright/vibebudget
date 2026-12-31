import { mergePayeesSchema, notSamePayeesSchema, payeeTagsSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

export function createPayeeRoutes({ withData }: AppContext) {
  return new Hono()
    .get('/tags', withData({ read: ['transactions.listTags'] }), async (request) =>
      request.json(await request.var.data.transactions.listTags(), HttpStatus.Ok),
    )

    .get('/payees', withData({ read: ['payees.listPayees'] }), async (request) =>
      request.json(await request.var.data.payees.listPayees(), HttpStatus.Ok),
    )

    .get('/payees/similar', withData({ read: ['payees.listSimilarPayees'] }), async (request) =>
      request.json(await request.var.data.payees.listSimilarPayees(), HttpStatus.Ok),
    )

    .post('/payees/not-same', withData({ write: ['payees'] }), zValidator('json', notSamePayeesSchema), async (request) => {
      await request.var.data.payees.markNotSame(request.req.valid('json'));
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .put('/payees/tags', withData({ write: ['payees'] }), zValidator('json', payeeTagsSchema), async (request) =>
      request.json(await request.var.data.payees.setPayeeTags(request.req.valid('json')), HttpStatus.Ok),
    )

    .post('/payees/merge', withData({ write: ['payees'] }), zValidator('json', mergePayeesSchema), async (request) =>
      request.json(await request.var.data.payees.mergePayees(request.req.valid('json')), HttpStatus.Ok),
    );
}
