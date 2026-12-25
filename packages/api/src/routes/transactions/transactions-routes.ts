import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { changeRoutes, editRoutes } from './edits.ts';
import { pairingRoutes, pendingPairingRoutes } from './pairing.ts';
import { payeeRoutes } from './payees.ts';
import { pendingRoutes } from './pending.ts';

export function transactionsRoutes(context: AppContext) {
  return new Hono()
    .route('/', editRoutes(context))
    .route('/', changeRoutes(context))
    .route('/', payeeRoutes(context))
    .route('/', pendingRoutes(context))
    .route('/', pairingRoutes(context))
    .route('/', pendingPairingRoutes(context));
}
