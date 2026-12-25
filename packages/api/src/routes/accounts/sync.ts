import { parseMonzoExport, toIsoDate, type StatementRow } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { type Context, Hono } from 'hono';
import { z } from 'zod';
import { BadRequestError } from '../../errors.ts';
import { HttpStatus } from '../../http-status.ts';
import { type AppContext, appAddress, idParam } from '../context.ts';
import { uploadedText } from '../upload.ts';
import { fillFromStatement } from './fill-from-statement.ts';

const statementQuery = z.object({ potMoves: z.enum(['true', 'false']).optional() });

async function uploadedStatement(c: Context): Promise<StatementRow[]> {
  try {
    return parseMonzoExport(await uploadedText(c));
  } catch (error) {
    throw new BadRequestError((error as Error).message);
  }
}

async function syncByHand({ bank, autoBudgeter }: AppContext, accountId: string, origin: string) {
  const before = await autoBudgeter.beforeSync();
  const result = await bank.syncAccount(accountId);
  const autoBudget = await autoBudgeter.afterSync([result], 'sync', origin, before);
  return { ...result, ...(autoBudget ? { autoBudget } : {}) };
}

export function accountSyncRoutes(context: AppContext) {
  const { deps, repository, now } = context;
  return new Hono()
    .post('/accounts/:id/unlink', zValidator('param', idParam), async (c) =>
      c.json(await repository.bankLinks.unlinkAccount(c.req.valid('param').id), HttpStatus.Ok),
    )

    .post('/accounts/:id/statement', zValidator('param', idParam), zValidator('query', statementQuery), async (c) => {
      const withPotMoves = c.req.valid('query').potMoves === 'true';
      return c.json(await fillFromStatement(context, c.req.valid('param').id, await uploadedStatement(c), withPotMoves), HttpStatus.Ok);
    })

    .post('/accounts/:id/reconcile', zValidator('param', idParam), async (c) =>
      c.json(await repository.accounts.reconcileAccount(c.req.valid('param').id, toIsoDate(now())), HttpStatus.Ok),
    )

    .post('/accounts/:id/sync', zValidator('param', idParam), async (c) =>
      c.json(await syncByHand(context, c.req.valid('param').id, new URL(appAddress(deps, c)).origin), HttpStatus.Ok),
    );
}
