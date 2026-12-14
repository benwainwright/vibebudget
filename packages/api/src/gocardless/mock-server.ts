import { serve } from '@hono/node-server';
import { createMockBank } from './mock-bank.ts';

// Runs the fake GoCardless API (see mock-bank.ts) for local development and e2e tests.
// MOCK_BANK_DATE (YYYY-MM-DD) pins "today" so the fake transactions have predictable dates.
const port = Number(process.env.MOCK_BANK_PORT ?? 4010);
const pinned = process.env.MOCK_BANK_DATE;
const today = pinned ? () => new Date(`${pinned}T12:00:00Z`) : undefined;
serve({ fetch: createMockBank({ publicUrl: `http://localhost:${port}`, today }).fetch, port }, () => {
  console.log(`Mock GoCardless API listening on http://localhost:${port}`);
});
