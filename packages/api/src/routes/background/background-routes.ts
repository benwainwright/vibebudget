import { Hono } from 'hono';
import type { AppDependencies } from '#src/routes/context.ts';
import { cronRoutes } from './cron.ts';
import type { JobsOf } from './jobs-of.ts';
import { webhookRoutes } from './webhooks.ts';

export function backgroundRoutes(dependencies: AppDependencies, jobsOf: JobsOf) {
  return new Hono()
    .route('/', cronRoutes(dependencies, jobsOf))
    .route('/', webhookRoutes(dependencies, jobsOf));
}
