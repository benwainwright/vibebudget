import { Hono } from 'hono';
import type { AppContext } from '#src/routes/context.ts';
import { autoBudgetRoutes } from './auto.ts';
import { dashboardRoutes } from './dashboard.ts';
import { forecastRoutes } from './forecast.ts';
import { monthRoutes } from './month.ts';
import { monthsRoutes } from './months.ts';
import { moveRoutes } from './moves.ts';
import { reportRoutes } from './reports.ts';
import { targetRoutes } from './targets.ts';

export function budgetRoutes(context: AppContext) {
  return new Hono()
    .route('/', monthRoutes(context))
    .route('/', monthsRoutes(context))
    .route('/', dashboardRoutes(context))
    .route('/', autoBudgetRoutes(context))
    .route('/', targetRoutes(context))
    .route('/', moveRoutes(context))
    .route('/', reportRoutes(context))
    .route('/', forecastRoutes(context));
}
