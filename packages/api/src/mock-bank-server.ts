import { hasText } from '@budget/core';
import { log } from './log.ts';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { createMonzoMock } from './monzo/mock-bank/create-monzo-mock.ts';

const DEFAULT_PORT = 4010;

const port = Number(process.env['MOCK_BANK_PORT'] ?? DEFAULT_PORT);
const pinned = process.env['MOCK_BANK_DATE'];
const readToday = hasText(pinned) ? () => new Date(`${pinned}T12:00:00Z`) : undefined;

const createMonzo = () => new Hono().route('/monzo', createMonzoMock({ today: readToday }));

const bank = { routes: createMonzo() };
const app = new Hono();
app.post('/mock/reset', (context) => {
  bank.routes = createMonzo();
  return context.json({ ok: true });
});
app.all('*', (context) => bank.routes.fetch(context.req.raw));

serve({ fetch: app.fetch, port }, () => {
  log.info(`Mock Monzo API listening on http://localhost:${String(port)}/monzo`);
});
