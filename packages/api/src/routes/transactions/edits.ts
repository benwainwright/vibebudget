import {
  matchesQuery,
  type QueryNode,
  parseQuery,
  createTransactionSchema,
  splitsSchema,
  transactionQuerySchema,
  bulkEditSchema,
  bulkDeleteSchema,
  updateTransactionSchema,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import type { TransactionFilter } from '../../repository/index.ts';
import { BadRequestError } from '../../errors.ts';
import { type AppContext, idParam } from '../context.ts';
import { HttpStatus } from '../../http-status.ts';

const DEFAULT_PAGE_SIZE = 100;

type TransactionSearch = z.infer<typeof transactionQuerySchema>;

function readQuery(text: string | undefined) {
  const parsed = parseQuery(text ?? '');
  if (!parsed.ok) throw new BadRequestError(parsed.error.message);
  return parsed;
}

/** The transactions a query matches, by id. */
async function idsMatching({ repository, automation }: AppContext, query: QueryNode, filter: TransactionFilter): Promise<string[]> {
  const [candidates, names] = await Promise.all([repository.transactions.searchable(filter), automation.names()]);
  return candidates.filter((transaction) => matchesQuery(query, transaction, names)).map((transaction) => transaction.id);
}

async function searchTransactions(context: AppContext, search: TransactionSearch) {
  const { accountId, uncategorised, tag, potId, q, limit, cursor, ...ordered } = search;
  const filter: TransactionFilter = { accountId, uncategorised: uncategorised === 'true', tag, potId };
  const { query, order } = readQuery(q);
  const ids = query ? await idsMatching(context, query, filter) : undefined;
  // A query's own order by wins.
  const sorting = order ? { sort: order.field, order: order.direction } : ordered;
  return context.repository.transactions.pageTransactions({ ...filter, ids }, Number(limit ?? DEFAULT_PAGE_SIZE), cursor, sorting);
}

/** Listing transactions, adding them and explaining them. */
export function editRoutes(context: AppContext) {
  const { repository, automation } = context;
  return (
    new Hono()
      .get('/transactions', zValidator('query', transactionQuerySchema), async (c) =>
        c.json(await searchTransactions(context, c.req.valid('query')), HttpStatus.Ok),
      )

      .post('/transactions', zValidator('json', createTransactionSchema), async (c) =>
        c.json(await repository.transactionEdits.createTransaction(c.req.valid('json')), HttpStatus.Created),
      )

      /** Why it has its category: which rules and schedules match it, and in what order they apply. */
      .get('/transactions/:id/category-explanation', zValidator('param', idParam), async (c) =>
        c.json(await automation.explain(c.req.valid('param').id), HttpStatus.Ok),
      )

      .put('/transactions/:id/splits', zValidator('param', idParam), zValidator('json', splitsSchema), async (c) =>
        c.json(await repository.splits.splitTransaction(c.req.valid('param').id, c.req.valid('json').splits), HttpStatus.Ok),
      )
  );
}

/** Changing and deleting transactions, one or many at once. */
export function changeRoutes({ repository }: AppContext) {
  return (
    new Hono()
      /** The same changes to many transactions: a category, a payee, tags to add or take off. */
      .post('/transactions/bulk', zValidator('json', bulkEditSchema), async (c) =>
        c.json(await repository.transactionEdits.bulkEdit(c.req.valid('json')), HttpStatus.Ok),
      )

      .post('/transactions/bulk-delete', zValidator('json', bulkDeleteSchema), async (c) =>
        c.json(await repository.transactionEdits.bulkDelete(c.req.valid('json').ids), HttpStatus.Ok),
      )

      .patch('/transactions/:id', zValidator('param', idParam), zValidator('json', updateTransactionSchema), async (c) =>
        c.json(await repository.transactionEdits.updateTransaction(c.req.valid('param').id, c.req.valid('json')), HttpStatus.Ok),
      )

      .delete('/transactions/:id', zValidator('param', idParam), async (c) => {
        await repository.transactionEdits.deleteTransaction(c.req.valid('param').id);
        return c.json({ ok: true }, HttpStatus.Ok);
      })
  );
}
