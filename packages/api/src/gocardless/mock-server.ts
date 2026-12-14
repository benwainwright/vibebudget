import { serve } from '@hono/node-server';
import { createMockBank } from './mock-bank.ts';

// Runs the fake GoCardless API (see mock-bank.ts) for local development and e2e tests.
const port = Number(process.env.MOCK_BANK_PORT ?? 4010);
serve({ fetch: createMockBank({ publicUrl: `http://localhost:${port}` }).fetch, port }, () => {
  console.log(`Mock GoCardless API listening on http://localhost:${port}`);
});
