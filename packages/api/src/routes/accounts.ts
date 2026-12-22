import {
  createAccountSchema,
  parseMonzoExport,
  sum,
  toIsoDate,
  updateAccountSchema,
  type StatementFill,
  type StatementRow,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { gunzipSync } from 'node:zlib';
import { z } from 'zod';
import { DAY_MS } from '../bank-provider.ts';
import { BadRequestError } from '../errors.ts';
import { type AppContext, appAddress, idParam } from './context.ts';

/** Days at the end of an export left to the bank feed, as long as card payments can stay pending. */
const RECENT_DAYS = 14;

/** Accounts. */
export function accountsRoutes({ deps, repository, bank, now, autoBudgeter, automation }: AppContext) {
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

      /**
       * Adds what's in a bank's export of the account and not in the app, with
       * rules and payee memory choosing categories as for a sync, then moves the
       * starting balance so the balance matches the bank's, from a sync first:
       * the export's history was in that balance all along. Ones you deleted
       * are left out, and so are moves to and from pots the app doesn't have
       * unless `potMoves=true`, and so is the last fortnight, which syncing
       * brings in. Takes Monzo's CSV export.
       */
      .post(
        '/accounts/:id/statement',
        zValidator('param', idParam),
        zValidator('query', z.object({ potMoves: z.enum(['true', 'false']).optional() })),
        async (c) => {
          const accountId = c.req.valid('param').id;
          let rows: StatementRow[];
          try {
            const raw = Buffer.from(await c.req.arrayBuffer());
            // Big exports come gzipped, as for importing everything.
            rows = parseMonzoExport((c.req.header('content-type') === 'application/gzip' ? gunzipSync(raw) : raw).toString('utf8'));
          } catch (error) {
            throw new BadRequestError((error as Error).message);
          }
          // Synced first, so the bank's balance it matches is today's, and so is the ledger's.
          await bank.syncAccount(accountId);
          const account = await repository.getAccount(accountId);
          // The last fortnight is the bank feed's: a payment from then may still be
          // pending, which the bank's balance doesn't count until it settles.
          const recent = toIsoDate(new Date(now().getTime() - RECENT_DAYS * DAY_MS));
          const { missing, deleted, potMoves } = await repository.missingFromStatement(
            accountId,
            rows.filter((row) => row.date < recent),
          );
          const categorised = await automation.forImport(
            accountId,
            missing.map(({ potTransfer: _, ...row }) => row),
          );
          const added = new Set(await repository.importNew(accountId, categorised));
          const today = toIsoDate(now());
          const withPots = c.req.valid('query').potMoves === 'true';
          const potMovesAdded = withPots ? await repository.addEarlierPotMoves(accountId, potMoves) : 0;
          // The pot moves were in the starting balance, which their account's own now holds instead.
          const potTotal = withPots ? sum(potMoves.map((move) => move.amount)) : 0;
          if (potTotal !== 0) await repository.adjustStartingBalance(accountId, -potTotal, today);
          const after = await repository.getAccount(accountId);
          const toBank = account.bankBalance === null ? 0 : account.bankBalance - after.balance;
          if (toBank !== 0) await repository.adjustStartingBalance(accountId, toBank, today);
          const startingBalanceChange = toBank - potTotal;
          const fill: StatementFill = {
            added: added.size,
            addedTotal: sum(categorised.filter((row) => added.has(row.importId)).map((row) => row.amount)),
            deleted,
            potMovesAdded,
            potMoves: withPots ? 0 : potMoves.length,
            startingBalanceChange,
            balance: after.balance + toBank,
          };
          return c.json(fill, 200);
        },
      )

      /** Adds a balance adjustment so the account matches what its bank last reported. */
      .post('/accounts/:id/reconcile', zValidator('param', idParam), async (c) =>
        c.json(await repository.reconcileAccount(c.req.valid('param').id, toIsoDate(now())), 200),
      )

      .post('/accounts/:id/sync', zValidator('param', idParam), async (c) => {
        const before = await autoBudgeter.beforeSync();
        const result = await bank.syncAccount(c.req.valid('param').id);
        const autoBudget = await autoBudgeter.afterSync([result], 'sync', new URL(appAddress(deps, c)).origin, before);
        return c.json({ ...result, ...(autoBudget ? { autoBudget } : {}) }, 200);
      })
  );
}
