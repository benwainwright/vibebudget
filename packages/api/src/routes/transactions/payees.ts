import { PAYEES, declareDataEtag } from '#src/app/data-etag.ts';
import { mergePayeesSchema, notSamePayeesSchema, payeeTagsSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

export function createPayeeRoutes({ repository }: AppContext) {
  return new Hono()
    .get('/tags', declareDataEtag(repository, { sources: ['transactions'] }), async (request) =>
      request.json(await repository.transactions.listTags(), HttpStatus.Ok),
    )

    .get('/payees', declareDataEtag(repository, { sources: PAYEES }), async (request) =>
      request.json(await repository.payees.listPayees(), HttpStatus.Ok),
    )

    .get('/payees/similar', declareDataEtag(repository, { sources: [...PAYEES, 'settings', 'payees-not-same'] }), async (request) =>
      request.json(await repository.payees.listSimilarPayees(), HttpStatus.Ok),
    )

    .post('/payees/not-same', zValidator('json', notSamePayeesSchema), async (request) => {
      await repository.payees.markNotSame(request.req.valid('json'));
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .put('/payees/tags', zValidator('json', payeeTagsSchema), async (request) =>
      request.json(await repository.payees.setPayeeTags(request.req.valid('json')), HttpStatus.Ok),
    )

    .post('/payees/merge', zValidator('json', mergePayeesSchema), async (request) =>
      request.json(await repository.payees.mergePayees(request.req.valid('json')), HttpStatus.Ok),
    );
}
