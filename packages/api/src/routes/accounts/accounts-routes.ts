import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { createLedgerRoutes } from './ledger.ts';
import { createAccountSyncRoutes } from './sync.ts';

export function createAccountsRoutes(context: AppContext) {
  return new Hono().route('/', createLedgerRoutes(context)).route('/', createAccountSyncRoutes(context));
}
