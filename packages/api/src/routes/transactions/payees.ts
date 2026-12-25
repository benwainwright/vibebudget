import { mergePayeesSchema, notSamePayeesSchema, payeeTagsSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { AppContext } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

export function payeeRoutes({ repository }: AppContext) {
  return new Hono()
    .get('/tags', async (c) => c.json(await repository.transactions.listTags(), HttpStatus.Ok))

    .get('/payees', async (c) => c.json(await repository.payees.listPayees(), HttpStatus.Ok))

    .get('/payees/similar', async (c) => c.json(await repository.payees.similarPayees(), HttpStatus.Ok))

    .post('/payees/not-same', zValidator('json', notSamePayeesSchema), async (c) => {
      await repository.payees.markNotSame(c.req.valid('json'));
      return c.json({ ok: true }, HttpStatus.Ok);
    })

    .put('/payees/tags', zValidator('json', payeeTagsSchema), async (c) =>
      c.json(await repository.payees.setPayeeTags(c.req.valid('json')), HttpStatus.Ok),
    )

    .post('/payees/merge', zValidator('json', mergePayeesSchema), async (c) =>
      c.json(await repository.payees.mergePayees(c.req.valid('json')), HttpStatus.Ok),
    );
}
