import { handEntrySchema, pairPendingSchema, pairSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

export function pairingRoutes({ repository }: AppContext) {
  return new Hono()
    .post('/transactions/by-hand', zValidator('json', handEntrySchema), async (request) =>
      request.json(
        await repository.typedIn.addByHand(request.req.valid('json')),
        HttpStatus.Created,
      ),
    )

    .get('/transactions/awaiting', async (request) =>
      request.json(await repository.typedIn.awaitingBank(), HttpStatus.Ok),
    )

    .get('/transactions/:id/pair-options', zValidator('param', idParameter), async (request) =>
      request.json(
        await repository.typedIn.pairOptions(request.req.valid('param').id),
        HttpStatus.Ok,
      ),
    )

    .post(
      '/transactions/:id/pair',
      zValidator('param', idParameter),
      zValidator('json', pairSchema),
      async (request) => {
        const { bankTransactionId, splits } = request.req.valid('json');
        return request.json(
          await repository.typedIn.pair({
            typedId: request.req.valid('param').id,
            bankId: bankTransactionId,
            splits,
          }),
          HttpStatus.Ok,
        );
      },
    )

    .post('/transactions/:id/keep', zValidator('param', idParameter), async (request) =>
      request.json(
        await repository.typedIn.keepWithoutBank(request.req.valid('param').id),
        HttpStatus.Ok,
      ),
    );
}

export function pendingPairingRoutes({ repository }: AppContext) {
  return new Hono()
    .get('/transactions/:id/pending-options', zValidator('param', idParameter), async (request) =>
      request.json(
        await repository.pendingPairs.pendingPairOptions(request.req.valid('param').id),
        HttpStatus.Ok,
      ),
    )

    .post(
      '/transactions/:id/pair-pending',
      zValidator('param', idParameter),
      zValidator('json', pairPendingSchema),
      async (request) =>
        request.json(
          await repository.pendingPairs.pairWithPending(
            request.req.valid('param').id,
            request.req.valid('json'),
          ),
          HttpStatus.Ok,
        ),
    );
}
