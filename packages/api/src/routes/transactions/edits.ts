import { LEDGER, SCHEDULES, declareDataEtag } from '#src/app/data-etag.ts';
import { declareEtag } from '#src/app/answer-not-modified.ts';
import {
  isQueryMatch,
  type QueryNode,
  parseQuery,
  newTransactionSchema,
  splitsSchema,
  transactionQuerySchema,
  bulkEditSchema,
  bulkDeleteSchema,
  updateTransactionSchema,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { z } from 'zod';
import type { TransactionFilter } from '#src/repository/shared.ts';
import { BadRequestError } from '#src/errors.ts';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';
import { requireAsSeen } from './require-as-seen.ts';

const DEFAULT_PAGE_SIZE = 100;

type TransactionSearch = z.infer<typeof transactionQuerySchema>;

function readQuery(text = '') {
  const parsed = parseQuery(text);
  if (!parsed.ok) {
    throw new BadRequestError(parsed.error.message);
  }
  return parsed;
}

interface IdsMatchingInput {
  appContext: AppContext;
  query: QueryNode;
  filter: TransactionFilter;
}

async function listIdsMatching({ appContext: { repository, automation }, query, filter }: IdsMatchingInput): Promise<string[]> {
  const [candidates, names] = await Promise.all([repository.transactions.listSearchable(filter), automation.readNames()]);
  return candidates.filter((transaction) => isQueryMatch({ query, item: transaction, names })).map((transaction) => transaction.id);
}

async function searchTransactions(context: AppContext, search: TransactionSearch) {
  const { accountId, uncategorised, tag, potId, q: queryText, limit, cursor, ...ordered } = search;
  const filter: TransactionFilter = { accountId, uncategorised: uncategorised === 'true', tag, potId };
  const { query, order } = readQuery(queryText);
  const ids = query ? await listIdsMatching({ appContext: context, query, filter }) : undefined;
  const sorting = order ? { sort: order.field, order: order.direction } : ordered;
  return context.repository.transactions.listTransactionPage({
    filter: { ...filter, ids },
    limit: Number(limit ?? DEFAULT_PAGE_SIZE),
    cursor,
    transactionOrder: sorting,
  });
}

export function editRoutes(context: AppContext) {
  const { repository, automation } = context;
  return new Hono()
    .get(
      '/transactions',
      declareEtag(async (request) => {
        const search = new URL(request.url).searchParams;
        const names = search.has('q') ? [...SCHEDULES, 'payee_tags'] : [];
        return repository.copies.listRevisions([...LEDGER, 'categories', ...names]);
      }),
      zValidator('query', transactionQuerySchema),
      async (request) => request.json(await searchTransactions(context, request.req.valid('query')), HttpStatus.Ok),
    )

    .post('/transactions', zValidator('json', newTransactionSchema), async (request) =>
      request.json(await repository.transactionEdits.createTransaction(request.req.valid('json')), HttpStatus.Created),
    )

    .get(
      '/transactions/:id/category-explanation',
      declareDataEtag(repository, { sources: [...LEDGER, ...SCHEDULES, 'rules', 'payee_tags', 'categories'] }),
      zValidator('param', idParameter),
      async (request) => request.json(await automation.explain(request.req.valid('param').id), HttpStatus.Ok),
    )

    .put('/transactions/:id/splits', zValidator('param', idParameter), zValidator('json', splitsSchema), async (request) =>
      request.json(
        await repository.splits.splitTransaction(request.req.valid('param').id, request.req.valid('json').splits),
        HttpStatus.Ok,
      ),
    );
}

export function changeRoutes({ repository }: AppContext) {
  return new Hono()
    .post('/transactions/bulk', zValidator('json', bulkEditSchema), async (request) =>
      request.json(await repository.transactionEdits.editInBulk(request.req.valid('json')), HttpStatus.Ok),
    )

    .post('/transactions/bulk-delete', zValidator('json', bulkDeleteSchema), async (request) =>
      request.json(await repository.transactionEdits.deleteInBulk(request.req.valid('json').ids), HttpStatus.Ok),
    )

    .patch('/transactions/:id', zValidator('param', idParameter), zValidator('json', updateTransactionSchema), async (request) => {
      const { id } = request.req.valid('param');
      const { was, ...changes } = request.req.valid('json');
      if (was) {
        requireAsSeen(await repository.transactions.getTransaction(id), { was, ...changes });
      }
      return request.json(await repository.transactionEdits.updateTransaction(id, changes), HttpStatus.Ok);
    })

    .post('/transactions/:id/settle', zValidator('param', idParameter), async (request) =>
      request.json(await repository.pending.settle(request.req.valid('param').id), HttpStatus.Ok),
    )

    .delete('/transactions/:id', zValidator('param', idParameter), async (request) => {
      await repository.transactionEdits.deleteTransaction(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
