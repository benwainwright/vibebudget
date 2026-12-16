import { toIsoDate } from '@budget/core';
import { Hono } from 'hono';
import type { EbTransaction } from './client.ts';

/**
 * A fake Enable Banking API for local development and the end-to-end tests,
 * so neither needs a real application or bank. It implements the endpoints
 * the app uses, and has one bank ("Mock Bank", GB) with one current account.
 *
 * Its consent page (`/mock/authorise/:id`) approves access immediately and
 * redirects back with a code, the way a real bank would after you log in.
 * Add `?deny=1` to it to simulate the user refusing.
 */
export function createEnableBankingMock(options: { publicUrl: string; today?: () => Date }) {
  const today = options.today ?? (() => new Date());
  const authorisations = new Map<string, { redirect: string; state: string }>();
  const codes = new Set<string>();
  const accountId = 'eb-mock-account-1';
  const pageSize = 2;
  let counter = 0;
  /** Total of transactions added through /mock/transactions, so balances stay right. */
  let added = 0;

  const day = (offset: number) => toIsoDate(new Date(today().getTime() + offset * 24 * 60 * 60 * 1000));
  const transactions: EbTransaction[] = [];
  const add = (transaction: Omit<EbTransaction, 'entry_reference' | 'status'>, status = 'BOOK') =>
    transactions.unshift({ entry_reference: `eb-tx-${++counter}`, status, ...transaction });
  const gbp = (amount: string) => ({ currency: 'GBP', amount });

  add({
    booking_date: day(-3),
    transaction_amount: gbp('2500.00'),
    credit_debit_indicator: 'CRDT',
    debtor: { name: 'ACME Payroll' },
    remittance_information: ['SALARY'],
  });
  add({
    booking_date: day(-2),
    transaction_amount: gbp('1200.00'),
    credit_debit_indicator: 'DBIT',
    creditor: { name: 'Landlord Ltd' },
    remittance_information: ['RENT'],
  });
  add({ booking_date: day(-1), transaction_amount: gbp('54.20'), credit_debit_indicator: 'DBIT', creditor: { name: 'Grocer & Co' } });
  add({
    booking_date: day(0),
    transaction_amount: gbp('12.99'),
    credit_debit_indicator: 'DBIT',
    remittance_information: ['STREAMING SUBSCRIPTION'],
  });
  // Pending card payments are not imported until they book.
  add(
    { transaction_date: day(0), transaction_amount: gbp('5.00'), credit_debit_indicator: 'DBIT', creditor: { name: 'Coffee Cart' } },
    'PDNG',
  );

  const app = new Hono();

  // Every API call needs a bearer JWT whose header names the application.
  app.use('*', async (c, next) => {
    if (c.req.path.includes('/mock/')) return next();
    const token = c.req.header('authorization')?.replace(/^Bearer /, '') ?? '';
    const [header] = token.split('.');
    try {
      const { kid, alg } = JSON.parse(Buffer.from(header as string, 'base64url').toString()) as { kid?: string; alg?: string };
      if (alg !== 'RS256' || !kid) throw new Error('bad header');
    } catch {
      return c.json({ message: 'Invalid JWT', code: 401 }, 401);
    }
    return next();
  });

  const aspsp = {
    name: 'Mock Bank',
    country: 'GB',
    logo: '',
    maximum_consent_validity: 180 * 24 * 60 * 60,
    psu_types: ['personal', 'business'],
    auth_methods: [],
    beta: false,
  };

  app.get('/aspsps', (c) => c.json({ aspsps: c.req.query('country') === 'GB' ? [aspsp] : [] }));

  app.post('/auth', async (c) => {
    const body = await c.req.json<{ aspsp: { name: string; country: string }; state: string; redirect_url: string }>();
    if (body.aspsp.name !== aspsp.name || body.aspsp.country !== aspsp.country) {
      return c.json({ message: 'ASPSP not found', code: 422 }, 422);
    }
    const id = `auth-${++counter}`;
    authorisations.set(id, { redirect: body.redirect_url, state: body.state });
    return c.json({ url: `${options.publicUrl}/mock/authorise/${id}`, authorization_id: id, psu_id_hash: 'mock' });
  });

  app.get('/mock/authorise/:id', (c) => {
    const authorisation = authorisations.get(c.req.param('id'));
    if (!authorisation) return c.text('Unknown authorisation', 404);
    const redirect = new URL(authorisation.redirect);
    redirect.searchParams.set('state', authorisation.state);
    if (c.req.query('deny')) {
      redirect.searchParams.set('error', 'access_denied');
      redirect.searchParams.set('error_description', 'You declined access at your bank');
    } else {
      const code = `code-${c.req.param('id')}`;
      codes.add(code);
      redirect.searchParams.set('code', code);
    }
    return c.redirect(redirect.toString());
  });

  app.post('/sessions', async (c) => {
    const { code } = await c.req.json<{ code: string }>();
    if (!codes.has(code)) return c.json({ message: 'Invalid code', code: 400 }, 400);
    return c.json({
      session_id: `session-${++counter}`,
      accounts: [
        {
          uid: accountId,
          account_id: { iban: 'GB00MOCK00000087654321' },
          name: 'Current Account',
          currency: 'GBP',
          cash_account_type: 'CACC',
          identification_hash: 'mock-hash',
          identification_hashes: ['mock-hash'],
        },
      ],
      aspsp: { name: aspsp.name, country: aspsp.country },
      psu_type: 'personal',
      access: { valid_until: day(180) },
    });
  });

  app.get('/accounts/:id/balances', (c) =>
    c.json({
      balances: [
        // £500 was in the account before the transactions above.
        { name: 'Available', balance_type: 'ITAV', balance_amount: gbp('9999.99') },
        { name: 'Booked', balance_type: 'ITBD', balance_amount: gbp((500 + 2500 - 1200 - 54.2 - 12.99 + added).toFixed(2)) },
      ],
    }),
  );

  app.get('/accounts/:id/transactions', (c) => {
    const from = c.req.query('date_from');
    const matching = transactions.filter(
      (transaction) => !from || ((transaction.booking_date ?? transaction.transaction_date) as string) >= from,
    );
    const start = Number(c.req.query('continuation_key') ?? 0);
    const next = start + pageSize;
    return c.json({
      transactions: matching.slice(start, next),
      continuation_key: next < matching.length ? String(next) : null,
    });
  });

  // Test helper: a new transaction appears at the bank.
  app.post('/mock/transactions', async (c) => {
    const body = await c.req.json<{ amount: string; name: string; date?: string }>();
    const amount = Number(body.amount);
    added += amount;
    add({
      booking_date: body.date ?? day(0),
      transaction_amount: gbp(Math.abs(amount).toFixed(2)),
      credit_debit_indicator: amount < 0 ? 'DBIT' : 'CRDT',
      ...(amount < 0 ? { creditor: { name: body.name } } : { debtor: { name: body.name } }),
    });
    return c.json({ ok: true }, 201);
  });

  return app;
}
