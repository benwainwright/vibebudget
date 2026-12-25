import { toIsoDate } from '@budget/core';
import { Hono } from 'hono';
import type { MonzoTransaction, MonzoWebhook } from './client.ts';

/**
 * A fake Monzo Developer API for local development and the end-to-end tests.
 * It has one current account and implements the endpoints the app uses.
 *
 * - `/auth` is the sign-in page: it redirects straight back with a code (add
 *   `deny=1` to simulate refusing).
 * - Like real Monzo, a new token can't read data until you approve it in the
 *   app. Here the first data request is refused and approval then happens by
 *   itself, so the app's "approve in the Monzo app" step can be tested.
 * - `POST /mock/expire` simulates Monzo's 90-day re-approval: existing tokens
 *   stop working until you reconnect.
 * - `POST /mock/transactions` adds a transaction (with `pending`, a card payment not settled yet); with `potId`, a bill paid from that pot (and with
 *   `listMove`, the move out of the pot that paid it, listed as its own transaction).
 *   Replies with the transaction, as Monzo's webhook would send it.
 * - `POST /mock/pots/:id/payments` makes a card payment from a pot (with `pending`, not settled yet; at `created`, or now). As Monzo does, it's
 *   listed only for the account behind the pot, which moves in and out of the pot name in their metadata.
 * - `POST /mock/settle` settles every pending card payment.
 * - `/webhooks` keeps the webhooks registered, but never calls them;
 *   `GET /mock/webhooks` lists them.
 * - It has three pots. Moving money in or out of one adds a pot transaction,
 *   as Monzo does, and a repeated dedupe id does nothing.
 * - `POST /mock/pots/:id/minimum` sets what must stay in a pot; like Monzo, a
 *   withdrawal that would go below it is refused as insufficient funds.
 */
export function createMonzoMock(options: { today?: () => Date } = {}) {
  const today = options.today ?? (() => new Date());
  const codes = new Set<string>();
  const tokens = new Map<string, { approved: boolean; expired: boolean }>();
  const refreshTokens = new Map<string, string>();
  const accountId = 'acc_mock_monzo';
  let counter = 0;
  /** Opening balance, in pence, before the transactions below. */
  let balance = 30000;

  const pots = [
    { id: 'pot_mock_holiday', name: 'Holiday', balance: 10000, currency: 'GBP', deleted: false },
    { id: 'pot_mock_bills', name: 'Bills', balance: 0, currency: 'GBP', deleted: false },
    { id: 'pot_mock_later', name: 'Later', balance: 0, currency: 'GBP', deleted: false },
    { id: 'pot_mock_old', name: 'Old pot', balance: 0, currency: 'GBP', deleted: true },
  ];
  const minimums = new Map<string, number>();
  /** Withdrawals from savings pots that have left the pot and not reached the account. */
  const dedupeIds = new Set<string>();
  let webhooks: MonzoWebhook[] = [];

  const at = (offset: number) => `${toIsoDate(new Date(today().getTime() + offset * 24 * 60 * 60 * 1000))}T09:00:00.000Z`;
  const transactions: MonzoTransaction[] = [];
  /** What's been paid by card from each pot, by the account Monzo has behind it. */
  const potPayments = new Map<string, MonzoTransaction[]>();
  const potAccountId = (potId: string) => `acc_${potId}`;
  const potMove = (potId: string) => ({ pot_id: potId, pot_account_id: potAccountId(potId) });
  const add = (transaction: Partial<MonzoTransaction> & { amount: number; created: string; description: string }) => {
    const settled = 'settled' in transaction ? transaction.settled : transaction.created;
    if (!transaction.decline_reason) balance += transaction.amount;
    transactions.push({ id: `tx_mock_${String(++counter)}`, currency: 'GBP', notes: '', ...transaction, settled });
  };
  add({ created: at(-4), amount: 200000, description: 'ACME PAYROLL', counterparty: { name: 'ACME Payroll' } });
  add({ created: at(-3), amount: -95000, description: 'LANDLORD LTD', counterparty: { name: 'Landlord Ltd' } });
  add({ created: at(-2), amount: -4210, description: 'GROCER & CO LONDON', merchant: { name: 'Grocer & Co' } });
  add({ created: at(-1), amount: -10000, description: 'pot_mock_holiday', metadata: potMove('pot_mock_holiday') });
  // Neither of these is imported: one was declined, the other hasn't settled yet.
  add({
    created: at(-1),
    amount: -2500,
    description: 'GADGET SHOP',
    merchant: { name: 'Gadget Shop' },
    decline_reason: 'INSUFFICIENT_FUNDS',
  });
  add({ created: at(0), amount: -350, description: 'COFFEE CART', merchant: { name: 'Coffee Cart' }, settled: '' });

  const issue = (approved: boolean) => {
    const access = `access_${String(++counter)}`;
    const refresh = `refresh_${String(counter)}`;
    tokens.set(access, { approved, expired: false });
    refreshTokens.set(refresh, access);
    return {
      access_token: access,
      refresh_token: refresh,
      expires_in: 21600,
      token_type: 'Bearer',
      user_id: 'user_mock',
      client_id: 'mock',
    };
  };

  const app = new Hono();

  app.get('/auth', (c) => {
    const redirect = new URL(c.req.query('redirect_uri') as string);
    redirect.searchParams.set('state', c.req.query('state') as string);
    if (c.req.query('deny')) {
      redirect.searchParams.set('error', 'access_denied');
      redirect.searchParams.set('error_description', 'You declined access in Monzo');
    } else {
      const code = `code_${String(++counter)}`;
      codes.add(code);
      redirect.searchParams.set('code', code);
    }
    return c.redirect(redirect.toString());
  });

  app.post('/oauth2/token', async (c) => {
    const form = await c.req.parseBody<Record<string, string>>();
    if (form.grant_type === 'authorization_code' && codes.delete(form.code as string)) return c.json(issue(false));
    if (form.grant_type === 'refresh_token') {
      const previous = refreshTokens.get(form.refresh_token as string);
      const state = previous ? tokens.get(previous) : undefined;
      if (state && previous) {
        refreshTokens.delete(form.refresh_token as string);
        tokens.delete(previous);
        const issued = issue(state.approved);
        (tokens.get(issued.access_token) as { expired: boolean }).expired = state.expired;
        return c.json(issued);
      }
    }
    return c.json({ code: 'bad_request.invalid_grant', message: 'Invalid grant' }, 400);
  });

  app.post('/mock/expire', (c) => {
    for (const state of tokens.values()) state.expired = true;
    return c.json({ ok: true });
  });

  app.post('/mock/transactions', async (c) => {
    const body = await c.req.json<{ amount: string; name: string; date?: string; potId?: string; listMove?: boolean; pending?: boolean }>();
    const amount = Math.round(Number(body.amount) * 100);
    // A bill paid from a pot comes out of the pot, as Monzo moves the money to the account to pay it.
    // Monzo may not list that move; with `listMove` it does.
    const pot = pots.find((candidate) => candidate.id === body.potId);
    if (pot) {
      pot.balance += amount;
      if (body.listMove) add({ created: at(0), amount: -amount, description: pot.id, scheme: 'uk_retail_pot', metadata: potMove(pot.id) });
      else balance -= amount;
    }
    add({
      created: body.date ? `${body.date}T12:00:00.000Z` : at(0),
      amount,
      description: body.name.toUpperCase(),
      merchant: { name: body.name },
      // A bill paid from a pot, as a direct debit.
      ...(body.potId ? { scheme: 'bacs', metadata: { pot_id: body.potId } } : {}),
      ...(body.pending ? { settled: '' } : {}),
    });
    return c.json({ ok: true, transaction: { account_id: accountId, ...transactions.at(-1) } }, 201);
  });

  app.get('/mock/webhooks', (c) => c.json({ webhooks }));

  app.post('/mock/pots/:id/minimum', async (c) => {
    minimums.set(c.req.param('id'), Math.round(Number((await c.req.json<{ minimum: string }>()).minimum) * 100));
    return c.json({ ok: true });
  });

  app.post('/mock/pots/:id/payments', async (c) => {
    const body = await c.req.json<{ amount: string; name: string; created?: string; pending?: boolean }>();
    const pot = pots.find((candidate) => candidate.id === c.req.param('id')) as (typeof pots)[number];
    const amount = Math.round(Number(body.amount) * 100);
    pot.balance += amount;
    const created = body.created ?? today().toISOString();
    const account = potAccountId(pot.id);
    potPayments.set(account, [
      ...(potPayments.get(account) ?? []),
      {
        id: `tx_mock_${String(++counter)}`,
        created,
        amount,
        currency: 'GBP',
        notes: '',
        description: body.name.toUpperCase(),
        merchant: { name: body.name },
        scheme: 'mastercard',
        settled: body.pending ? '' : created,
      },
    ]);
    return c.json({ ok: true }, 201);
  });

  app.post('/mock/settle', (c) => {
    for (const transaction of [...transactions, ...[...potPayments.values()].flat()]) {
      if (!transaction.settled && !transaction.decline_reason) transaction.settled = today().toISOString();
    }
    return c.json({ ok: true });
  });

  // Data endpoints need an approved, unexpired access token.
  app.use('*', async (c, next) => {
    const state = tokens.get(c.req.header('authorization')?.replace(/^Bearer /, '') ?? '');
    if (!state) return c.json({ code: 'unauthorized.bad_access_token', message: 'Invalid access token' }, 401);
    if (state.expired || !state.approved) {
      // The user approves in the app after the first refused request.
      state.approved = true;
      return c.json({ code: 'forbidden.insufficient_permissions', message: 'Access forbidden due to insufficient permissions' }, 403);
    }
    return next();
  });

  app.get('/accounts', (c) =>
    c.json({
      accounts: [
        {
          id: accountId,
          description: 'user_mock',
          created: at(-400),
          closed: false,
          type: 'uk_retail',
          currency: 'GBP',
          account_number: '55551234',
        },
        { id: 'acc_mock_closed', description: 'user_mock', created: at(-900), closed: true, type: 'uk_retail', currency: 'GBP' },
      ],
    }),
  );

  app.get('/balance', (c) =>
    c.json({ balance, total_balance: balance + pots.reduce((total, pot) => total + pot.balance, 0), currency: 'GBP', spend_today: 0 }),
  );

  app.get('/pots', (c) => c.json({ pots }));

  app.get('/webhooks', (c) => c.json({ webhooks: webhooks.filter((webhook) => webhook.account_id === c.req.query('account_id')) }));

  app.post('/webhooks', async (c) => {
    const form = await c.req.parseBody<Record<string, string>>();
    const webhook = { id: `webhook_mock_${String(++counter)}`, account_id: form.account_id as string, url: form.url as string };
    webhooks.push(webhook);
    return c.json({ webhook });
  });

  app.delete('/webhooks/:id', (c) => {
    webhooks = webhooks.filter((webhook) => webhook.id !== c.req.param('id'));
    return c.json({});
  });

  app.put('/pots/:id/:direction{deposit|withdraw}', async (c) => {
    const pot = pots.find((candidate) => candidate.id === c.req.param('id'));
    if (!pot) return c.json({ code: 'not_found', message: 'Pot not found' }, 404);
    const form = await c.req.parseBody<Record<string, string>>();
    const amount = Number(form.amount) * (c.req.param('direction') === 'deposit' ? 1 : -1);
    if (!dedupeIds.has(form.dedupe_id as string)) {
      if (balance - amount < 0 || pot.balance + amount < (minimums.get(pot.id) ?? 0))
        return c.json({ code: 'bad_request.insufficient_funds', message: 'Insufficient funds' }, 400);
      dedupeIds.add(form.dedupe_id as string);
      pot.balance += amount;
      add({ created: at(0), amount: -amount, description: pot.id, scheme: 'uk_retail_pot', metadata: potMove(pot.id) });
    }
    return c.json(pot);
  });

  app.get('/transactions', (c) => {
    const since = c.req.query('since') ?? '';
    const before = c.req.query('before') ?? '9999';
    const limit = Number(c.req.query('limit') ?? 30);
    const asked = c.req.query('account_id') as string;
    const listed = asked.startsWith(potAccountId('pot_')) ? (potPayments.get(asked) ?? []) : transactions;
    const position = listed.findIndex((transaction) => transaction.id === since);
    const after = position >= 0 ? listed.slice(position + 1) : listed.filter((transaction) => transaction.created > since);
    return c.json({ transactions: after.filter((transaction) => transaction.created < before).slice(0, limit) });
  });

  return app;
}
