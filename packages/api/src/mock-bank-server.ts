import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { createMonzoMock } from './monzo/mock-bank.ts';

const DEFAULT_PORT = 4010;

const port = Number(process.env['MOCK_BANK_PORT'] ?? DEFAULT_PORT);
const pinned = process.env['MOCK_BANK_DATE'];
const today = pinned ? () => new Date(`${pinned}T12:00:00Z`) : undefined;

const monzo = () => new Hono().route('/monzo', createMonzoMock({ today }));

let current = monzo();
const app = new Hono();
app.post('/mock/reset', (context) => {
  current = monzo();
  return context.json({ ok: true });
});
app.all('*', (context) => current.fetch(context.req.raw));

serve({ fetch: app.fetch, port }, () => {
  console.log(`Mock Monzo API listening on http://localhost:${String(port)}/monzo`);
});
