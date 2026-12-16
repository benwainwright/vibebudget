import { toIsoDate } from '@budget/core';
import { Hono } from 'hono';
import type { GcRequisition, GcTransaction } from './client.ts';

/**
 * A fake GoCardless Bank Account Data API for local development and the
 * end-to-end tests, so neither needs real bank credentials. It implements just
 * the endpoints the app uses, and has one bank ("Mock Bank") with one account.
 *
 * Its consent page (`/mock/authorise/:id`) approves the link immediately and
 * redirects back to the app, the way a real bank would after you log in.
 */
export function createMockBank(options: { publicUrl: string; today?: () => Date }) {
  const today = options.today ?? (() => new Date());
  const requisitions = new Map<string, GcRequisition & { redirect: string }>();
  const accountId = 'mock-account-1';
  let counter = 0;
  /** Total of transactions added through /mock/transactions, so balances stay right. */
  let added = 0;
  const extra = () => added;

  const day = (offset: number) => toIsoDate(new Date(today().getTime() + offset * 24 * 60 * 60 * 1000));
  const transactions: GcTransaction[] = [];
  const add = (transaction: Omit<GcTransaction, 'transactionId'>) =>
    transactions.unshift({ transactionId: `mock-tx-${++counter}`, ...transaction });

  add({
    bookingDate: day(-3),
    transactionAmount: { amount: '2500.00', currency: 'GBP' },
    debtorName: 'ACME Payroll',
    remittanceInformationUnstructured: 'SALARY',
  });
  add({
    bookingDate: day(-2),
    transactionAmount: { amount: '-1200.00', currency: 'GBP' },
    creditorName: 'Landlord Ltd',
    remittanceInformationUnstructured: 'RENT',
  });
  add({ bookingDate: day(-1), transactionAmount: { amount: '-54.20', currency: 'GBP' }, creditorName: 'Grocer & Co' });
  add({
    bookingDate: day(0),
    transactionAmount: { amount: '-12.99', currency: 'GBP' },
    remittanceInformationUnstructured: 'STREAMING SUBSCRIPTION',
  });

  const app = new Hono();

  app.post('/api/v2/token/new/', (c) =>
    c.json({ access: 'mock-access', access_expires: 86400, refresh: 'mock-refresh', refresh_expires: 2592000 }),
  );

  // Registered after the token route, so it guards every other API route.
  app.use('/api/v2/*', async (c, next) => {
    if (c.req.header('authorization') !== 'Bearer mock-access') return c.json({ detail: 'Invalid token' }, 401);
    return next();
  });

  const institution = {
    id: 'MOCK_BANK',
    name: 'Mock Bank',
    bic: 'MOCKGB00',
    transaction_total_days: '730',
    max_access_valid_for_days: '180',
    countries: ['GB'],
    logo: '',
  };

  app.get('/api/v2/institutions/', (c) => c.json(c.req.query('country')?.toUpperCase() === 'GB' ? [institution] : []));
  app.get('/api/v2/institutions/:id/', (c) =>
    c.req.param('id') === institution.id ? c.json(institution) : c.json({ detail: 'Not found' }, 404),
  );

  app.post('/api/v2/agreements/enduser/', async (c) => {
    const body = await c.req.json<{ max_historical_days: number; access_valid_for_days: number }>();
    return c.json({ id: `agreement-${++counter}`, ...body }, 201);
  });

  app.post('/api/v2/requisitions/', async (c) => {
    const body = await c.req.json<{ redirect: string; reference: string }>();
    const id = `requisition-${++counter}`;
    const requisition = {
      id,
      status: 'CR' as const,
      reference: body.reference,
      redirect: body.redirect,
      accounts: [],
      link: `${options.publicUrl}/mock/authorise/${id}`,
    };
    requisitions.set(id, requisition);
    return c.json(requisition, 201);
  });

  app.get('/api/v2/requisitions/:id/', (c) => {
    const requisition = requisitions.get(c.req.param('id'));
    return requisition ? c.json(requisition) : c.json({ detail: 'Not found' }, 404);
  });

  app.get('/api/v2/accounts/:id/details/', (c) =>
    c.json({ account: { currency: 'GBP', name: 'Current Account', iban: 'GB00MOCK00000012345678' } }),
  );

  app.get('/api/v2/accounts/:id/balances/', (c) =>
    c.json({
      balances: [
        {
          balanceType: 'interimBooked',
          // £500 was in the account before the transactions above.
          balanceAmount: { currency: 'GBP', amount: (500 + 2500 - 1200 - 54.2 - 12.99 + extra()).toFixed(2) },
        },
      ],
    }),
  );

  app.get('/api/v2/accounts/:id/transactions/', (c) => {
    const from = c.req.query('date_from');
    const booked = transactions.filter((transaction) => !from || (transaction.bookingDate as string) >= from);
    return c.json({ transactions: { booked, pending: [] } });
  });

  // The fake bank consent page.
  app.get('/mock/authorise/:id', (c) => {
    const requisition = requisitions.get(c.req.param('id'));
    if (!requisition) return c.text('Unknown requisition', 404);
    requisition.status = 'LN';
    requisition.accounts = [accountId];
    const redirect = new URL(requisition.redirect);
    redirect.searchParams.set('ref', requisition.reference);
    return c.redirect(redirect.toString());
  });

  // Test helper: a new transaction appears at the bank.
  app.post('/mock/transactions', async (c) => {
    const body = await c.req.json<{ amount: string; name: string; date?: string }>();
    const amount = Number(body.amount);
    added += amount;
    add({
      bookingDate: body.date ?? day(0),
      transactionAmount: { amount: body.amount, currency: 'GBP' },
      ...(amount < 0 ? { creditorName: body.name } : { debtorName: body.name }),
    });
    return c.json({ ok: true }, 201);
  });

  return app;
}
