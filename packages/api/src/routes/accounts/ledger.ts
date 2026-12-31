import { declareDataEtag } from '#src/app/data-etag.ts';
import { newAccountSchema, updateAccountSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, idParameter } from '#src/routes/context.ts';

export function createLedgerRoutes({ repository, readToday: today }: AppContext) {
  return new Hono()
    .get(
      '/accounts',
      declareDataEtag(repository, { sources: ['accounts', 'bank_links', 'transactions', 'withdrawal_categories'] }),
      async (request) => request.json(await repository.accounts.listAccounts(), HttpStatus.Ok),
    )

    .post('/accounts', zValidator('json', newAccountSchema), async (request) =>
      request.json(await repository.accounts.createAccount(request.req.valid('json'), today()), HttpStatus.Created),
    )

    .patch('/accounts/:id', zValidator('param', idParameter), zValidator('json', updateAccountSchema), async (request) =>
      request.json(
        await repository.accounts.updateAccount(request.req.valid('param').id, { changes: request.req.valid('json'), today: today() }),
        HttpStatus.Ok,
      ),
    )

    .delete('/accounts/:id', zValidator('param', idParameter), async (request) => {
      await repository.accounts.deleteAccount(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
