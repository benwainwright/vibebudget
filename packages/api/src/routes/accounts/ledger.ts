import { newAccountSchema, updateAccountSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, idParameter } from '#src/routes/context.ts';

export function createLedgerRoutes({ withData, readToday: today }: AppContext) {
  return new Hono()
    .get('/accounts', withData({ read: ['accounts.listAccounts'] }), async (request) =>
      request.json(await request.var.data.accounts.listAccounts(), HttpStatus.Ok),
    )

    .post('/accounts', withData({ write: ['accounts'] }), zValidator('json', newAccountSchema), async (request) =>
      request.json(await request.var.data.accounts.createAccount(request.req.valid('json'), today()), HttpStatus.Created),
    )

    .patch(
      '/accounts/:id',
      withData({ write: ['accounts'] }),
      zValidator('param', idParameter),
      zValidator('json', updateAccountSchema),
      async (request) =>
        request.json(
          await request.var.data.accounts.updateAccount(request.req.valid('param').id, {
            changes: request.req.valid('json'),
            today: today(),
          }),
          HttpStatus.Ok,
        ),
    )

    .delete('/accounts/:id', withData({ write: ['accounts'] }), zValidator('param', idParameter), async (request) => {
      await request.var.data.accounts.deleteAccount(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
