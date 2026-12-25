import { Hono } from 'hono';
import type { AppContext } from '../context.ts';
import { autoBudgetRoutes } from './auto.ts';
import { dashboardRoutes } from './dashboard.ts';
import { forecastRoutes } from './forecast.ts';
import { monthRoutes } from './month.ts';
import { moveRoutes } from './moves.ts';
import { reportRoutes } from './reports.ts';
import { targetRoutes } from './targets.ts';

/** The budget, the home page and reports. */
export function budgetRoutes(context: AppContext) {
  return new Hono()
    .route('/', monthRoutes(context))
    .route('/', dashboardRoutes(context))
    .route('/', autoBudgetRoutes(context))
    .route('/', targetRoutes(context))
    .route('/', moveRoutes(context))
    .route('/', reportRoutes(context))
    .route('/', forecastRoutes(context));
}
