import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { ledgerRoutes } from './ledger.ts';
import { accountSyncRoutes } from './sync.ts';

export function accountsRoutes(context: AppContext) {
  return new Hono().route('/', ledgerRoutes(context)).route('/', accountSyncRoutes(context));
}
