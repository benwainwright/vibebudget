import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { changeRoutes } from './changes.ts';
import { createPaymentRoutes } from './payments.ts';
import { createSeriesEditRoutes, createSeriesRoutes } from './series.ts';
import { createSuggestionRoutes } from './suggestions.ts';

export function createSchedulesRoutes(context: AppContext) {
  return new Hono()
    .route('/', createSeriesRoutes(context))
    .route('/', createSeriesEditRoutes(context))
    .route('/', createSuggestionRoutes(context))
    .route('/', createPaymentRoutes(context))
    .route('/', changeRoutes(context));
}
