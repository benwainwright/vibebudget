import { handEntrySchema, pairPendingSchema, pairSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParam } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

export function pairingRoutes({ repository }: AppContext) {
  return new Hono()
    .post('/transactions/by-hand', zValidator('json', handEntrySchema), async (c) =>
      c.json(await repository.typedIn.addByHand(c.req.valid('json')), HttpStatus.Created),
    )

    .get('/transactions/awaiting', async (c) => c.json(await repository.typedIn.awaitingBank(), HttpStatus.Ok))

    .get('/transactions/:id/pair-options', zValidator('param', idParam), async (c) =>
      c.json(await repository.typedIn.pairOptions(c.req.valid('param').id), HttpStatus.Ok),
    )

    .post('/transactions/:id/pair', zValidator('param', idParam), zValidator('json', pairSchema), async (c) => {
      const { bankTransactionId, splits } = c.req.valid('json');
      return c.json(await repository.typedIn.pair(c.req.valid('param').id, bankTransactionId, splits), HttpStatus.Ok);
    })

    .post('/transactions/:id/keep', zValidator('param', idParam), async (c) =>
      c.json(await repository.typedIn.keepWithoutBank(c.req.valid('param').id), HttpStatus.Ok),
    );
}

export function pendingPairingRoutes({ repository }: AppContext) {
  return new Hono()
    .get('/transactions/:id/pending-options', zValidator('param', idParam), async (c) =>
      c.json(await repository.pendingPairs.pendingPairOptions(c.req.valid('param').id), HttpStatus.Ok),
    )

    .post('/transactions/:id/pair-pending', zValidator('param', idParam), zValidator('json', pairPendingSchema), async (c) =>
      c.json(await repository.pendingPairs.pairWithPending(c.req.valid('param').id, c.req.valid('json')), HttpStatus.Ok),
    );
}
