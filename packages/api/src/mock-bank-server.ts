import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { createMonzoMock } from './monzo/mock-bank.ts';

const DEFAULT_PORT = 4010;

// Runs a fake Monzo API for local development and the e2e tests, at
// http://localhost:4010/monzo (sign-in page /monzo/auth).
// MOCK_BANK_DATE (YYYY-MM-DD) pins "today" so the fake transactions have predictable dates.
const port = Number(process.env.MOCK_BANK_PORT ?? DEFAULT_PORT);
const pinned = process.env.MOCK_BANK_DATE;
const today = pinned ? () => new Date(`${pinned}T12:00:00Z`) : undefined;

const monzo = () => new Hono().route('/monzo', createMonzoMock({ today }));

let current = monzo();
const app = new Hono();
// Puts Monzo back as it started, so each end-to-end test file starts afresh.
app.post('/mock/reset', (c) => {
  current = monzo();
  return c.json({ ok: true });
});
app.all('*', (c) => current.fetch(c.req.raw));

serve({ fetch: app.fetch, port }, () => {
  console.log(`Mock Monzo API listening on http://localhost:${String(port)}/monzo`);
});
