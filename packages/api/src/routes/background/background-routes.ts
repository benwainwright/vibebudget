import { Hono } from 'hono';
import type { AppDependencies } from '#src/routes/context.ts';
import { createCronRoutes } from './cron.ts';
import type { JobsOf } from './jobs-of.ts';
import { createWebhookRoutes } from './webhooks.ts';

export function createBackgroundRoutes(dependencies: AppDependencies, jobsOf: JobsOf) {
  return new Hono().route('/', createCronRoutes(dependencies, jobsOf)).route('/', createWebhookRoutes(dependencies, jobsOf));
}
