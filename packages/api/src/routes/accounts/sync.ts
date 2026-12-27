import { parseMonzoExport, type StatementRow, messageOf } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { type Context, Hono } from 'hono';
import { z } from 'zod';
import { BadRequestError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, appAddress, idParameter } from '#src/routes/context.ts';
import { uploadedText } from '#src/routes/upload.ts';
import { fillFromStatement } from './fill-from-statement.ts';

export const statementQuery = z.object({ potMoves: z.enum(['true', 'false']).optional() });

async function uploadedStatement(request: Context): Promise<StatementRow[]> {
  try {
    return parseMonzoExport(await uploadedText(request));
  } catch (error) {
    throw new BadRequestError(messageOf(error));
  }
}

interface SyncByHandInput {
  appContext: AppContext;
  accountId: string;
  address: string;
}

async function syncByHand({
  appContext: { bank, autoBudgeter },
  accountId,
  address,
}: SyncByHandInput) {
  const { origin } = new URL(address);
  const before = await autoBudgeter.beforeSync();
  const result = await bank.syncAccount(accountId);
  const autoBudget = await autoBudgeter.afterSync({
    results: [result],
    via: 'sync',
    origin,
    before,
  });
  return { ...result, ...(autoBudget && { autoBudget }) };
}

function historyRoutes(context: AppContext) {
  const { repository, today } = context;
  return new Hono()
    .post('/accounts/:id/unlink', zValidator('param', idParameter), async (request) =>
      request.json(
        await repository.bankLinks.unlinkAccount(request.req.valid('param').id),
        HttpStatus.Ok,
      ),
    )

    .post(
      '/accounts/:id/statement',
      zValidator('param', idParameter),
      zValidator('query', statementQuery),
      async (request) => {
        const isWithPotMoves = request.req.valid('query').potMoves === 'true';
        return request.json(
          await fillFromStatement({
            filler: context,
            accountId: request.req.valid('param').id,
            rows: await uploadedStatement(request),
            withPotMoves: isWithPotMoves,
          }),
          HttpStatus.Ok,
        );
      },
    )

    .post('/accounts/:id/reconcile', zValidator('param', idParameter), async (request) =>
      request.json(
        await repository.accounts.reconcileAccount(request.req.valid('param').id, today()),
        HttpStatus.Ok,
      ),
    );
}

export function accountSyncRoutes(context: AppContext) {
  return new Hono()
    .route('/', historyRoutes(context))

    .post('/accounts/:id/sync', zValidator('param', idParameter), async (request) =>
      request.json(
        await syncByHand({
          appContext: context,
          accountId: request.req.valid('param').id,
          address: appAddress(context.deps, request),
        }),
        HttpStatus.Ok,
      ),
    );
}
