import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { changeRoutes, editRoutes } from './edits.ts';
import { createPairingRoutes } from './pairing.ts';
import { createPayeeRoutes } from './payees.ts';

export function createTransactionsRoutes(context: AppContext) {
  return new Hono()
    .route('/', editRoutes(context))
    .route('/', changeRoutes(context))
    .route('/', createPayeeRoutes(context))
    .route('/', createPairingRoutes(context));
}
