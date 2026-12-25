import { Hono } from 'hono';
import type { AppDependencies } from '../context.ts';
import { cronRoutes } from './cron.ts';
import type { JobsOf } from './jobs-of.ts';
import { webhookRoutes } from './webhooks.ts';

export function backgroundRoutes(deps: AppDependencies, jobsOf: JobsOf) {
  return new Hono().route('/', cronRoutes(deps, jobsOf)).route('/', webhookRoutes(deps, jobsOf));
}
