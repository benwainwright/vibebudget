import { parseMonzoExport, type StatementRow, getMessage } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { type Context, Hono } from 'hono';
import { z } from 'zod';
import { attempt } from '#src/attempt.ts';
import type { IncomeArrived } from '#src/bank-service/types.ts';
import { BadRequestError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, findAppAddress, idParameter } from '#src/routes/context.ts';
import { readUploadedText } from '#src/routes/upload.ts';
import { FILL_STORES, fillFromStatement } from './fill-from-statement.ts';

export const statementQuery = z.object({ potMoves: z.enum(['true', 'false']).optional() });

async function readUploadedStatement(request: Context): Promise<StatementRow[]> {
  try {
    return parseMonzoExport(await readUploadedText(request));
  } catch (error) {
    throw new BadRequestError(getMessage(error));
  }
}

interface SyncByHandInput {
  appContext: AppContext;
  accountId: string;
  address: string;
}

async function syncByHand({ appContext: { bank, autoBudgeter }, accountId, address }: SyncByHandInput) {
  const { origin } = new URL(address);
  const before = await autoBudgeter.readBeforeSync();
  const income: IncomeArrived[] = [];
  const onIncome = (arrived: IncomeArrived[]) => {
    income.push(...arrived);
  };
  const shareOut = () => autoBudgeter.runAfterSync({ results: [{ accountId, imported: 0, income }], via: 'sync', origin, before });
  const result = await attempt(
    () => bank.syncAccount(accountId, { onIncome }),
    async (error) => {
      await shareOut();
      throw error;
    },
  );
  const autoBudget = await shareOut();
  return { ...result, ...(autoBudget && { autoBudget }) };
}

function createHistoryRoutes(context: AppContext) {
  const { withData, readToday } = context;
  return new Hono()
    .post('/accounts/:id/unlink', withData({ write: ['bankLinks'] }), zValidator('param', idParameter), async (request) =>
      request.json(await request.var.data.bankLinks.unlinkAccount(request.req.valid('param').id), HttpStatus.Ok),
    )

    .post(
      '/accounts/:id/statement',
      withData({ write: FILL_STORES }),
      zValidator('param', idParameter),
      zValidator('query', statementQuery),
      async (request) => {
        const isWithPotMoves = request.req.valid('query').potMoves === 'true';
        return request.json(
          await fillFromStatement({
            filler: { ...context, data: request.var.data },
            accountId: request.req.valid('param').id,
            rows: await readUploadedStatement(request),
            withPotMoves: isWithPotMoves,
          }),
          HttpStatus.Ok,
        );
      },
    )

    .post('/accounts/:id/reconcile', withData({ write: ['accounts'] }), zValidator('param', idParameter), async (request) =>
      request.json(await request.var.data.accounts.reconcileAccount(request.req.valid('param').id, readToday()), HttpStatus.Ok),
    );
}

export function createAccountSyncRoutes(context: AppContext) {
  return new Hono()
    .route('/', createHistoryRoutes(context))

    .post('/accounts/:id/sync', zValidator('param', idParameter), async (request) =>
      request.json(
        await syncByHand({
          appContext: context,
          accountId: request.req.valid('param').id,
          address: findAppAddress(context.deps, request),
        }),
        HttpStatus.Ok,
      ),
    );
}
