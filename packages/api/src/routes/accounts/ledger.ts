import { newAccountSchema, toIsoDate, updateAccountSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '../../http-status.ts';
import { type AppContext, idParameter } from '../context.ts';

export function ledgerRoutes({ repository, now }: AppContext) {
  return new Hono()
    .get('/accounts', async (request) => request.json(await repository.accounts.listAccounts(), HttpStatus.Ok))

    .post('/accounts', zValidator('json', newAccountSchema), async (request) =>
      request.json(await repository.accounts.createAccount(request.req.valid('json'), toIsoDate(now())), HttpStatus.Created),
    )

    .patch('/accounts/:id', zValidator('param', idParameter), zValidator('json', updateAccountSchema), async (request) =>
      request.json(await repository.accounts.updateAccount(request.req.valid('param').id, request.req.valid('json')), HttpStatus.Ok),
    )

    .delete('/accounts/:id', zValidator('param', idParameter), async (request) => {
      await repository.accounts.deleteAccount(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
