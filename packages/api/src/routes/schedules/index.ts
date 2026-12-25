import { Hono } from 'hono';
import type { AppContext } from '../context.ts';
import { changeRoutes } from './changes.ts';
import { paymentRoutes } from './payments.ts';
import { seriesEditRoutes, seriesRoutes } from './series.ts';
import { suggestionRoutes } from './suggestions.ts';

/** Scheduled transactions. */
export function schedulesRoutes(context: AppContext) {
  return new Hono()
    .route('/', seriesRoutes(context))
    .route('/', seriesEditRoutes(context))
    .route('/', suggestionRoutes(context))
    .route('/', paymentRoutes(context))
    .route('/', changeRoutes(context));
}
