import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { createEnableBankingMock } from './enablebanking/mock-bank.ts';
import { createMockBank } from './gocardless/mock-bank.ts';
import { createMonzoMock } from './monzo/mock-bank.ts';

// Runs fake bank APIs for local development and the e2e tests:
//   GoCardless at      http://localhost:4010
//   Enable Banking at  http://localhost:4010/enablebanking
//   Monzo at           http://localhost:4010/monzo (sign-in page /monzo/auth)
// MOCK_BANK_DATE (YYYY-MM-DD) pins "today" so the fake transactions have predictable dates.
const port = Number(process.env.MOCK_BANK_PORT ?? 4010);
const pinned = process.env.MOCK_BANK_DATE;
const today = pinned ? () => new Date(`${pinned}T12:00:00Z`) : undefined;
const publicUrl = `http://localhost:${port}`;

function banks() {
  const app = new Hono();
  app.route('/monzo', createMonzoMock({ today }));
  app.route('/enablebanking', createEnableBankingMock({ publicUrl: `${publicUrl}/enablebanking`, today }));
  app.route('/', createMockBank({ publicUrl, today }));
  return app;
}

let current = banks();
const app = new Hono();
// Puts every bank back as it started, so each end-to-end test file starts afresh.
app.post('/mock/reset', (c) => {
  current = banks();
  return c.json({ ok: true });
});
app.all('*', (c) => current.fetch(c.req.raw));

serve({ fetch: app.fetch, port }, () => {
  console.log(`Mock bank APIs listening: GoCardless ${publicUrl}, Enable Banking ${publicUrl}/enablebanking, Monzo ${publicUrl}/monzo`);
});
