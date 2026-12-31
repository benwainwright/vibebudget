import { handEntrySchema, pairSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';

export function createPairingRoutes({ withData }: AppContext) {
  return new Hono()
    .post('/transactions/by-hand', withData({ write: ['typedIn'] }), zValidator('json', handEntrySchema), async (request) =>
      request.json(await request.var.data.typedIn.addByHand(request.req.valid('json')), HttpStatus.Created),
    )

    .get('/transactions/awaiting', withData({ read: ['typedIn.listAwaitingBank'] }), async (request) =>
      request.json(await request.var.data.typedIn.listAwaitingBank(), HttpStatus.Ok),
    )

    .get('/transactions/:id/pair-options', withData({ read: ['typedIn.pairOptions'] }), zValidator('param', idParameter), async (request) =>
      request.json(await request.var.data.typedIn.pairOptions(request.req.valid('param').id), HttpStatus.Ok),
    )

    .post(
      '/transactions/:id/pair',
      withData({ write: ['typedIn'] }),
      zValidator('param', idParameter),
      zValidator('json', pairSchema),
      async (request) => {
        const { bankTransactionId, splits } = request.req.valid('json');
        return request.json(
          await request.var.data.typedIn.pair({ typedId: request.req.valid('param').id, bankId: bankTransactionId, splits }),
          HttpStatus.Ok,
        );
      },
    )

    .post('/transactions/:id/keep', withData({ write: ['typedIn'] }), zValidator('param', idParameter), async (request) =>
      request.json(await request.var.data.typedIn.keepWithoutBank(request.req.valid('param').id), HttpStatus.Ok),
    );
}
