import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { changeRoutes, editRoutes } from './edits.ts';
import { pairingRoutes } from './pairing.ts';
import { payeeRoutes } from './payees.ts';

export function transactionsRoutes(context: AppContext) {
  return new Hono()
    .route('/', editRoutes(context))
    .route('/', changeRoutes(context))
    .route('/', payeeRoutes(context))
    .route('/', pairingRoutes(context));
}
