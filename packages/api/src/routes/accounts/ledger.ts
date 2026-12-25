import { createAccountSchema, toIsoDate, updateAccountSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { HttpStatus } from '../../http-status.ts';
import { type AppContext, idParam } from '../context.ts';

/** Making and changing accounts. */
export function ledgerRoutes({ repository, now }: AppContext) {
  return new Hono()
    .get('/accounts', async (c) => c.json(await repository.accounts.listAccounts(), HttpStatus.Ok))

    .post('/accounts', zValidator('json', createAccountSchema), async (c) =>
      c.json(await repository.accounts.createAccount(c.req.valid('json'), toIsoDate(now())), HttpStatus.Created),
    )

    .patch('/accounts/:id', zValidator('param', idParam), zValidator('json', updateAccountSchema), async (c) =>
      c.json(await repository.accounts.updateAccount(c.req.valid('param').id, c.req.valid('json')), HttpStatus.Ok),
    )

    .delete('/accounts/:id', zValidator('param', idParam), async (c) => {
      await repository.accounts.deleteAccount(c.req.valid('param').id);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
