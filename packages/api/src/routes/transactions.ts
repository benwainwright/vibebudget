import {
  matchesQuery,
  parseQuery,
  createTransactionSchema,
  splitsSchema,
  transactionQuerySchema,
  handEntrySchema,
  pairPendingSchema,
  pairSchema,
  pendingCategorySchema,
  mergePayeesSchema,
  notSamePayeesSchema,
  bulkEditSchema,
  bulkDeleteSchema,
  payeeTagsSchema,
  updateTransactionSchema,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import type { TransactionFilter } from '../repository/index.ts';
import { type AppContext, idParam } from './context.ts';

/** Transactions, tags, payees and pending payments. */
export function transactionsRoutes({ repository, automation }: AppContext) {
  return (
    new Hono()
      .get('/transactions', zValidator('query', transactionQuerySchema), async (c) => {
        const { accountId, uncategorised, tag, potId, q, limit, cursor, ...ordered } = c.req.valid('query');
        const filter: TransactionFilter = { accountId, uncategorised: uncategorised === 'true', tag, potId };
        const parsed = parseQuery(q ?? '');
        if (!parsed.ok) return c.json({ error: parsed.error.message }, 400);
        if (parsed.query) {
          const [candidates, names] = await Promise.all([repository.searchable(filter), automation.names()]);
          filter.ids = candidates
            .filter((transaction) => matchesQuery(parsed.query, transaction, names))
            .map((transaction) => transaction.id);
        }
        // A query's own order by wins.
        const order = parsed.order ? { sort: parsed.order.field, order: parsed.order.direction } : ordered;
        return c.json(await repository.pageTransactions(filter, Number(limit ?? 100), cursor, order), 200);
      })

      .get('/tags', async (c) => c.json(await repository.listTags(), 200))

      .get('/payees', async (c) => c.json(await repository.listPayees(), 200))

      /** Payees that look like one under several names, to merge. */
      .get('/payees/similar', async (c) => c.json(await repository.similarPayees(), 200))

      /** These look alike but aren't the same payee, so stop suggesting them together. */
      .post('/payees/not-same', zValidator('json', notSamePayeesSchema), async (c) => {
        await repository.markNotSame(c.req.valid('json'));
        return c.json({ ok: true }, 200);
      })

      /** Gives a payee these tags, for queries such as `payee.tag = bar`. */
      .put('/payees/tags', zValidator('json', payeeTagsSchema), async (c) =>
        c.json(await repository.setPayeeTags(c.req.valid('json')), 200),
      )

      /** Gives transactions with any of the payees one name, with rules for the ones to come. */
      .post('/payees/merge', zValidator('json', mergePayeesSchema), async (c) =>
        c.json(await repository.mergePayees(c.req.valid('json')), 200),
      )

      /** Chooses a category for a pending payment, which it keeps when it settles. */
      .put(
        '/pending/:accountId/:importId',
        zValidator('param', z.object({ accountId: z.string().min(1), importId: z.string().min(1) })),
        zValidator('json', pendingCategorySchema),
        async (c) => {
          const { accountId, importId } = c.req.valid('param');
          return c.json(await repository.categorisePending(accountId, importId, c.req.valid('json')), 200);
        },
      )

      /** Settles a pending payment now, rather than waiting for the bank. */
      .post(
        '/pending/:accountId/:importId/settle',
        zValidator('param', z.object({ accountId: z.string().min(1), importId: z.string().min(1) })),
        async (c) => {
          const { accountId, importId } = c.req.valid('param');
          return c.json(await repository.settlePending(accountId, importId), 200);
        },
      )

      /** Card payments the bank hasn't settled yet, newest first. */
      .get('/pending', zValidator('query', z.object({ accountId: z.string().min(1).optional() })), async (c) =>
        c.json(await repository.listPending(c.req.valid('query').accountId), 200),
      )

      .post('/transactions', zValidator('json', createTransactionSchema), async (c) =>
        c.json(await repository.createTransaction(c.req.valid('json')), 201),
      )

      /** A transaction typed in by hand, which waits for the bank's to pair with. */
      .post('/transactions/by-hand', zValidator('json', handEntrySchema), async (c) =>
        c.json(await repository.addByHand(c.req.valid('json')), 201),
      )

      .get('/transactions/awaiting', async (c) => c.json(await repository.awaitingBank(), 200))

      .get('/transactions/:id/pair-options', zValidator('param', idParam), async (c) =>
        c.json(await repository.pairOptions(c.req.valid('param').id), 200),
      )

      .post('/transactions/:id/pair', zValidator('param', idParam), zValidator('json', pairSchema), async (c) => {
        const { bankTransactionId, splits } = c.req.valid('json');
        return c.json(await repository.pair(c.req.valid('param').id, bankTransactionId, splits), 200);
      })

      /** Why it has its category: which rules and schedules match it, and in what order they apply. */
      .get('/transactions/:id/category-explanation', zValidator('param', idParam), async (c) =>
        c.json(await automation.explain(c.req.valid('param').id), 200),
      )

      .get('/transactions/:id/pending-options', zValidator('param', idParam), async (c) =>
        c.json(await repository.pendingPairOptions(c.req.valid('param').id), 200),
      )

      /** Pairs it with a payment the bank hasn't settled yet, which it becomes when it settles. */
      .post('/transactions/:id/pair-pending', zValidator('param', idParam), zValidator('json', pairPendingSchema), async (c) =>
        c.json(await repository.pairWithPending(c.req.valid('param').id, c.req.valid('json')), 200),
      )

      /** Stops it waiting for the bank's, such as for cash the bank will never see. */
      .post('/transactions/:id/keep', zValidator('param', idParam), async (c) =>
        c.json(await repository.keepWithoutBank(c.req.valid('param').id), 200),
      )

      /** The same changes to many transactions: a category, a payee, tags to add or take off. */
      .post('/transactions/bulk', zValidator('json', bulkEditSchema), async (c) =>
        c.json(await repository.bulkEdit(c.req.valid('json')), 200),
      )

      .post('/transactions/bulk-delete', zValidator('json', bulkDeleteSchema), async (c) =>
        c.json(await repository.bulkDelete(c.req.valid('json').ids), 200),
      )

      .patch('/transactions/:id', zValidator('param', idParam), zValidator('json', updateTransactionSchema), async (c) =>
        c.json(await repository.updateTransaction(c.req.valid('param').id, c.req.valid('json')), 200),
      )

      .put('/transactions/:id/splits', zValidator('param', idParam), zValidator('json', splitsSchema), async (c) =>
        c.json(await repository.splitTransaction(c.req.valid('param').id, c.req.valid('json').splits), 200),
      )

      .delete('/transactions/:id', zValidator('param', idParam), async (c) => {
        await repository.deleteTransaction(c.req.valid('param').id);
        return c.json({ ok: true }, 200);
      })
  );
}
