import { required } from '@budget/core';
import { Hono, type Context } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { MonzoWebhook } from '#src/monzo/types.ts';
import { ACCOUNT_ID, type MockMonzo } from './mock-monzo.ts';

const OPENED_DAYS_AGO = 400;
const CLOSED_OPENED_DAYS_AGO = 900;
const DEFAULT_PAGE = 30;
const LATEST = '9999';

const accountsOf = (monzo: MockMonzo) => [
  {
    id: ACCOUNT_ID,
    description: 'user_mock',
    created: monzo.daysFromNow(-OPENED_DAYS_AGO),
    closed: false,
    type: 'uk_retail',
    currency: 'GBP',
    account_number: '55551234',
  },
  {
    id: 'acc_mock_closed',
    description: 'user_mock',
    created: monzo.daysFromNow(-CLOSED_OPENED_DAYS_AGO),
    closed: true,
    type: 'uk_retail',
    currency: 'GBP',
  },
];

function pageOfTransactions(monzo: MockMonzo, { req: request }: Context) {
  const since = request.query('since') ?? '';
  const before = request.query('before') ?? LATEST;
  const listed = monzo.transactionsOf(required(request.query('account_id')));
  const position = listed.findIndex((transaction) => transaction.id === since);
  const after =
    position === -1
      ? listed.filter((transaction) => transaction.created > since)
      : listed.slice(position + 1);
  return after
    .filter((transaction) => transaction.created < before)
    .slice(0, Number(request.query('limit') ?? DEFAULT_PAGE));
}

async function movePot(monzo: MockMonzo, context: Context) {
  const pot = monzo.potWith(context.req.param('id'));
  if (!pot) {
    return context.json({ code: 'not_found', message: 'Pot not found' }, HttpStatus.NotFound);
  }
  const { amount: asked, dedupe_id: dedupeId } =
    await context.req.parseBody<Record<'amount' | 'dedupe_id', string>>();
  const amount = context.req.param('direction') === 'deposit' ? Number(asked) : -Number(asked);
  if (monzo.hasMoved(dedupeId)) {
    return context.json(pot, HttpStatus.Ok);
  }
  if (!monzo.isMovePossible(pot, amount)) {
    return context.json(
      { code: 'bad_request.insufficient_funds', message: 'Insufficient funds' },
      HttpStatus.BadRequest,
    );
  }
  monzo.moveOnce({ pot, amount, dedupeId });
  return context.json(pot, HttpStatus.Ok);
}

const webhookRoutes = (monzo: MockMonzo) =>
  new Hono()
    .get('/webhooks', (context) => {
      const webhooks = monzo.webhooks.filter(
        (webhook) => webhook.account_id === context.req.query('account_id'),
      );
      return context.json({ webhooks }, HttpStatus.Ok);
    })

    .post('/webhooks', async (context) => {
      const { account_id: accountId, url } =
        await context.req.parseBody<Record<'account_id' | 'url', string>>();
      const webhook: MonzoWebhook = {
        id: monzo.nextId('webhook_mock'),
        account_id: accountId,
        url,
      };
      monzo.webhooks.push(webhook);
      return context.json({ webhook }, HttpStatus.Ok);
    })

    .delete('/webhooks/:id', (context) => {
      monzo.removeWebhook(context.req.param('id'));
      return context.json({}, HttpStatus.Ok);
    });

export function monzoRoutes(monzo: MockMonzo) {
  return new Hono()
    .get('/accounts', (context) => context.json({ accounts: accountsOf(monzo) }, HttpStatus.Ok))

    .get('/balance', (context) =>
      context.json(
        {
          balance: monzo.balance,
          total_balance: monzo.totalBalance,
          currency: 'GBP',
          spend_today: 0,
        },
        HttpStatus.Ok,
      ),
    )

    .get('/pots', (context) => context.json({ pots: monzo.pots }, HttpStatus.Ok))

    .put('/pots/:id/:direction{deposit|withdraw}', (context) => movePot(monzo, context))

    .get('/transactions', (context) =>
      context.json({ transactions: pageOfTransactions(monzo, context) }, HttpStatus.Ok),
    )

    .route('/', webhookRoutes(monzo));
}
