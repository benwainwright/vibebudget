import { createAccountSchema, toIsoDate, updateAccountSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AppContext, idParam } from './context.ts';

/** Accounts. */
export function accountsRoutes({ repository, bank, now, autoBudgeter }: AppContext) {
  return (
    new Hono()
      .get('/accounts', async (c) => c.json(await repository.listAccounts(), 200))

      .post('/accounts', zValidator('json', createAccountSchema), async (c) =>
        c.json(await repository.createAccount(c.req.valid('json'), toIsoDate(now())), 201),
      )

      .patch('/accounts/:id', zValidator('param', idParam), zValidator('json', updateAccountSchema), async (c) =>
        c.json(await repository.updateAccount(c.req.valid('param').id, c.req.valid('json')), 200),
      )

      .delete('/accounts/:id', zValidator('param', idParam), async (c) => {
        await repository.deleteAccount(c.req.valid('param').id);
        return c.json({ ok: true }, 200);
      })

      /** Stops syncing with the bank; the account and its transactions stay. */
      .post('/accounts/:id/unlink', zValidator('param', idParam), async (c) =>
        c.json(await repository.unlinkAccount(c.req.valid('param').id), 200),
      )

      /**
       * Gives a newly linked bank account's link to an older copy of it, such as
       * an imported account, so it syncs on from there without duplicates.
       */
      .post(
        '/accounts/:id/move-link',
        zValidator('param', idParam),
        zValidator('json', z.object({ toAccountId: z.string().min(1) })),
        async (c) => {
          const { toAccountId } = c.req.valid('json');
          await repository.moveBankLink(c.req.valid('param').id, toAccountId);
          const { imported } = await bank.syncAccount(toAccountId);
          return c.json({ account: await repository.getAccount(toAccountId), imported }, 200);
        },
      )

      /** Adds a balance adjustment so the account matches what its bank last reported. */
      .post('/accounts/:id/reconcile', zValidator('param', idParam), async (c) =>
        c.json(await repository.reconcileAccount(c.req.valid('param').id, toIsoDate(now())), 200),
      )

      .post('/accounts/:id/sync', zValidator('param', idParam), async (c) => {
        const result = await bank.syncAccount(c.req.valid('param').id);
        const autoBudget = await autoBudgeter.afterSync([result]);
        return c.json({ ...result, ...(autoBudget ? { autoBudget } : {}) }, 200);
      })
  );
}
