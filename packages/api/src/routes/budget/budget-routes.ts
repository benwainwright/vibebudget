import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { createAutoBudgetRoutes } from './auto.ts';
import { createDashboardRoutes } from './dashboard.ts';
import { createForecastRoutes } from './forecast.ts';
import { createMonthRoutes } from './month.ts';
import { createMonthsRoutes } from './months.ts';
import { moveRoutes } from './moves.ts';
import { reportRoutes } from './reports.ts';
import { createReviewRoutes } from './review.ts';
import { createTargetRoutes } from './targets.ts';

export function createBudgetRoutes(context: AppContext) {
  return new Hono()
    .route('/', createMonthRoutes(context))
    .route('/', createMonthsRoutes(context))
    .route('/', createDashboardRoutes(context))
    .route('/', createAutoBudgetRoutes(context))
    .route('/', createTargetRoutes(context))
    .route('/', moveRoutes(context))
    .route('/', reportRoutes(context))
    .route('/', createReviewRoutes(context))
    .route('/', createForecastRoutes(context));
}
