import { toIsoDate } from '@budget/core';
import { Hono } from 'hono';
import type { MonzoTransaction, MonzoWebhook } from './client.ts';

const potAccountId = (potId: string) => `acc_${potId}`;

const potMove = (potId: string) => ({ pot_id: potId, pot_account_id: potAccountId(potId) });

export function createMonzoMock(options: { today?: (() => Date) | undefined } = {}) {
  const today = options.today ?? (() => new Date());
  const codes = new Set<string>();
  const tokens = new Map<string, { approved: boolean; expired: boolean }>();
  const refreshTokens = new Map<string, string>();
  const accountId = 'acc_mock_monzo';
  let counter = 0;
  let balance = 30_000;

  const pots = [
    { id: 'pot_mock_holiday', name: 'Holiday', balance: 10_000, currency: 'GBP', deleted: false },
    { id: 'pot_mock_bills', name: 'Bills', balance: 0, currency: 'GBP', deleted: false },
    { id: 'pot_mock_later', name: 'Later', balance: 0, currency: 'GBP', deleted: false },
    { id: 'pot_mock_old', name: 'Old pot', balance: 0, currency: 'GBP', deleted: true },
  ];
  const minimums = new Map<string, number>();
  const dedupeIds = new Set<string>();
  let webhooks: MonzoWebhook[] = [];

  const at = (offset: number) => `${toIsoDate(new Date(today().getTime() + offset * 24 * 60 * 60 * 1000))}T09:00:00.000Z`;
  const transactions: MonzoTransaction[] = [];
  const potPayments = new Map<string, MonzoTransaction[]>();
  const add = (transaction: Partial<MonzoTransaction> & { amount: number; created: string; description: string }) => {
    const settled = 'settled' in transaction ? transaction.settled : transaction.created;
    if (!transaction.decline_reason) balance += transaction.amount;
    transactions.push({ id: `tx_mock_${String(++counter)}`, currency: 'GBP', notes: '', ...transaction, settled });
  };
  add({ created: at(-4), amount: 200_000, description: 'ACME PAYROLL', counterparty: { name: 'ACME Payroll' } });
  add({ created: at(-3), amount: -95_000, description: 'LANDLORD LTD', counterparty: { name: 'Landlord Ltd' } });
  add({ created: at(-2), amount: -4210, description: 'GROCER & CO LONDON', merchant: { name: 'Grocer & Co' } });
  add({ created: at(-1), amount: -10_000, description: 'pot_mock_holiday', metadata: potMove('pot_mock_holiday') });
  add({
    created: at(-1),
    amount: -2500,
    description: 'GADGET SHOP',
    merchant: { name: 'Gadget Shop' },
    decline_reason: 'INSUFFICIENT_FUNDS',
  });
  add({ created: at(0), amount: -350, description: 'COFFEE CART', merchant: { name: 'Coffee Cart' }, settled: '' });

  const issue = (isApproved: boolean) => {
    const access = `access_${String(++counter)}`;
    const refresh = `refresh_${String(counter)}`;
    tokens.set(access, { approved: isApproved, expired: false });
    refreshTokens.set(refresh, access);
    return {
      access_token: access,
      refresh_token: refresh,
      expires_in: 21_600,
      token_type: 'Bearer',
      user_id: 'user_mock',
      client_id: 'mock',
    };
  };

  const app = new Hono();

  app.get('/auth', (context) => {
    const redirect = new URL(context.req.query('redirect_uri') as string);
    redirect.searchParams.set('state', context.req.query('state') as string);
    if (context.req.query('deny')) {
      redirect.searchParams.set('error', 'access_denied');
      redirect.searchParams.set('error_description', 'You declined access in Monzo');
    } else {
      const code = `code_${String(++counter)}`;
      codes.add(code);
      redirect.searchParams.set('code', code);
    }
    return context.redirect(redirect.toString());
  });

  app.post('/oauth2/token', async (context) => {
    const form = await context.req.parseBody<Record<string, string>>();
    if (form['grant_type'] === 'authorization_code' && codes.delete(form['code'] as string)) return context.json(issue(false));
    if (form['grant_type'] === 'refresh_token') {
      const previous = refreshTokens.get(form['refresh_token'] as string);
      const state = previous ? tokens.get(previous) : undefined;
      if (state && previous) {
        refreshTokens.delete(form['refresh_token'] as string);
        tokens.delete(previous);
        const issued = issue(state.approved);
        (tokens.get(issued.access_token) as { expired: boolean }).expired = state.expired;
        return context.json(issued);
      }
    }
    return context.json({ code: 'bad_request.invalid_grant', message: 'Invalid grant' }, 400);
  });

  app.post('/mock/expire', (context) => {
    for (const state of tokens.values()) state.expired = true;
    return context.json({ ok: true });
  });

  app.post('/mock/transactions', async (context) => {
    const body = await context.req.json<{
      amount: string;
      name: string;
      date?: string;
      potId?: string;
      listMove?: boolean;
      pending?: boolean;
    }>();
    const amount = Math.round(Number(body.amount) * 100);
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
      ...(body.potId && { scheme: 'bacs', metadata: { pot_id: body.potId } }),
      ...(body.pending && { settled: '' }),
    });
    return context.json({ ok: true, transaction: { account_id: accountId, ...transactions.at(-1) } }, 201);
  });

  app.get('/mock/webhooks', (context) => context.json({ webhooks }));

  app.post('/mock/pots/:id/minimum', async (context) => {
    minimums.set(context.req.param('id'), Math.round(Number((await context.req.json<{ minimum: string }>()).minimum) * 100));
    return context.json({ ok: true });
  });

  app.post('/mock/pots/:id/payments', async (context) => {
    const body = await context.req.json<{ amount: string; name: string; created?: string; pending?: boolean }>();
    const pot = pots.find((candidate) => candidate.id === context.req.param('id')) as (typeof pots)[number];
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
    return context.json({ ok: true }, 201);
  });

  app.post('/mock/settle', (context) => {
    for (const transaction of [...transactions, ...[...potPayments.values()].flat()]) {
      if (!transaction.settled && !transaction.decline_reason) transaction.settled = today().toISOString();
    }
    return context.json({ ok: true });
  });

  app.use('*', async (context, next) => {
    const state = tokens.get(context.req.header('authorization')?.replace(/^Bearer /, '') ?? '');
    if (!state) return context.json({ code: 'unauthorized.bad_access_token', message: 'Invalid access token' }, 401);
    if (state.expired || !state.approved) {
      state.approved = true;
      return context.json({ code: 'forbidden.insufficient_permissions', message: 'Access forbidden due to insufficient permissions' }, 403);
    }
    return next();
  });

  app.get('/accounts', (context) =>
    context.json({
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

  app.get('/balance', (context) =>
    context.json({
      balance,
      total_balance: balance + pots.reduce((total, pot) => total + pot.balance, 0),
      currency: 'GBP',
      spend_today: 0,
    }),
  );

  app.get('/pots', (context) => context.json({ pots }));

  app.get('/webhooks', (context) =>
    context.json({ webhooks: webhooks.filter((webhook) => webhook.account_id === context.req.query('account_id')) }),
  );

  app.post('/webhooks', async (context) => {
    const form = await context.req.parseBody<Record<string, string>>();
    const webhook = { id: `webhook_mock_${String(++counter)}`, account_id: form['account_id'] as string, url: form['url'] as string };
    webhooks.push(webhook);
    return context.json({ webhook });
  });

  app.delete('/webhooks/:id', (context) => {
    webhooks = webhooks.filter((webhook) => webhook.id !== context.req.param('id'));
    return context.json({});
  });

  app.put('/pots/:id/:direction{deposit|withdraw}', async (context) => {
    const pot = pots.find((candidate) => candidate.id === context.req.param('id'));
    if (!pot) return context.json({ code: 'not_found', message: 'Pot not found' }, 404);
    const form = await context.req.parseBody<Record<string, string>>();
    const amount = Number(form['amount']) * (context.req.param('direction') === 'deposit' ? 1 : -1);
    if (!dedupeIds.has(form['dedupe_id'] as string)) {
      if (balance < amount || pot.balance + amount < (minimums.get(pot.id) ?? 0))
        return context.json({ code: 'bad_request.insufficient_funds', message: 'Insufficient funds' }, 400);
      dedupeIds.add(form['dedupe_id'] as string);
      pot.balance += amount;
      add({ created: at(0), amount: -amount, description: pot.id, scheme: 'uk_retail_pot', metadata: potMove(pot.id) });
    }
    return context.json(pot);
  });

  app.get('/transactions', (context) => {
    const since = context.req.query('since') ?? '';
    const before = context.req.query('before') ?? '9999';
    const limit = Number(context.req.query('limit') ?? 30);
    const asked = context.req.query('account_id') as string;
    const listed = asked.startsWith(potAccountId('pot_')) ? (potPayments.get(asked) ?? []) : transactions;
    const position = listed.findIndex((transaction) => transaction.id === since);
    const after = position === -1 ? listed.filter((transaction) => transaction.created > since) : listed.slice(position + 1);
    return context.json({ transactions: after.filter((transaction) => transaction.created < before).slice(0, limit) });
  });

  return app;
}
