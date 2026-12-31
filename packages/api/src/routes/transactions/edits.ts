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
import { type Context, Hono } from 'hono';
import type { z } from 'zod';
import { NAME_READS, readQueryNames } from '#src/automation/names.ts';
import { LEDGER, SCHEDULES } from '#src/data/read-sources.ts';
import type { Access } from '#src/data/with-data.ts';
import type { TransactionFilter } from '#src/repository/shared.ts';
import { BadRequestError } from '#src/errors.ts';
import { type AppContext, idParameter } from '#src/routes/context.ts';
import { HttpStatus } from '#src/http-status.ts';
import { requireAsSeen } from './require-as-seen.ts';

const DEFAULT_PAGE_SIZE = 100;
const SEARCH_READS = ['transactions.listTransactionPage', 'transactions.listSearchable'] as const;

type SearchData = Access<(typeof SEARCH_READS)[number] | (typeof NAME_READS)[number]>;

type TransactionSearch = z.infer<typeof transactionQuerySchema>;

function readQuery(text = '') {
  const parsed = parseQuery(text);
  if (!parsed.ok) {
    throw new BadRequestError(parsed.error.message);
  }
  return parsed;
}

interface IdsMatchingInput {
  data: SearchData;
  query: QueryNode;
  filter: TransactionFilter;
}

async function listIdsMatching({ data, query, filter }: IdsMatchingInput): Promise<string[]> {
  const [candidates, names] = await Promise.all([data.transactions.listSearchable(filter), readQueryNames(data)]);
  return candidates.filter((transaction) => isQueryMatch({ query, item: transaction, names })).map((transaction) => transaction.id);
}

async function searchTransactions(data: SearchData, search: TransactionSearch) {
  const { accountId, uncategorised, tag, potId, q: queryText, limit, cursor, ...ordered } = search;
  const filter: TransactionFilter = { accountId, uncategorised: uncategorised === 'true', tag, potId };
  const { query, order } = readQuery(queryText);
  const ids = query ? await listIdsMatching({ data, query, filter }) : undefined;
  const sorting = order ? { sort: order.field, order: order.direction } : ordered;
  return data.transactions.listTransactionPage({
    filter: { ...filter, ids },
    limit: Number(limit ?? DEFAULT_PAGE_SIZE),
    cursor,
    transactionOrder: sorting,
  });
}

const isSearch = (context: Context): boolean => context.req.query('q') !== undefined;

const SEARCH_DATA = { read: SEARCH_READS, readWhen: { reads: NAME_READS, isNeeded: isSearch } } as const;

export function editRoutes({ withData, automation, readToday }: AppContext) {
  return new Hono()
    .get(
      '/transactions',
      withData({ ...SEARCH_DATA, addToEtag: (context) => (isSearch(context) ? readToday() : null) }),
      zValidator('query', transactionQuerySchema),
      async (request) => request.json(await searchTransactions(request.var.data, request.req.valid('query')), HttpStatus.Ok),
    )

    .post('/transactions', withData({ write: ['transactionEdits'] }), zValidator('json', newTransactionSchema), async (request) =>
      request.json(await request.var.data.transactionEdits.createTransaction(request.req.valid('json')), HttpStatus.Created),
    )

    .get(
      '/transactions/:id/category-explanation',
      withData({ sources: [...LEDGER, ...SCHEDULES, 'rules', 'payee_tags', 'categories'], addToEtag: readToday }),
      zValidator('param', idParameter),
      async (request) => request.json(await automation.explain(request.req.valid('param').id), HttpStatus.Ok),
    )

    .put(
      '/transactions/:id/splits',
      withData({ write: ['splits'] }),
      zValidator('param', idParameter),
      zValidator('json', splitsSchema),
      async (request) =>
        request.json(
          await request.var.data.splits.splitTransaction(request.req.valid('param').id, request.req.valid('json').splits),
          HttpStatus.Ok,
        ),
    );
}

export function changeRoutes({ withData }: AppContext) {
  return new Hono()
    .post('/transactions/bulk', withData({ write: ['transactionEdits'] }), zValidator('json', bulkEditSchema), async (request) =>
      request.json(await request.var.data.transactionEdits.editInBulk(request.req.valid('json')), HttpStatus.Ok),
    )

    .post('/transactions/bulk-delete', withData({ write: ['transactionEdits'] }), zValidator('json', bulkDeleteSchema), async (request) =>
      request.json(await request.var.data.transactionEdits.deleteInBulk(request.req.valid('json').ids), HttpStatus.Ok),
    )

    .patch(
      '/transactions/:id',
      withData({ write: ['transactions', 'transactionEdits'] }),
      zValidator('param', idParameter),
      zValidator('json', updateTransactionSchema),
      async (request) => {
        const { id } = request.req.valid('param');
        const { was, ...changes } = request.req.valid('json');
        if (was) {
          requireAsSeen(await request.var.data.transactions.getTransaction(id), { was, ...changes });
        }
        return request.json(await request.var.data.transactionEdits.updateTransaction(id, changes), HttpStatus.Ok);
      },
    )

    .post('/transactions/:id/settle', withData({ write: ['pending'] }), zValidator('param', idParameter), async (request) =>
      request.json(await request.var.data.pending.settle(request.req.valid('param').id), HttpStatus.Ok),
    )

    .delete('/transactions/:id', withData({ write: ['transactionEdits'] }), zValidator('param', idParameter), async (request) => {
      await request.var.data.transactionEdits.deleteTransaction(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
