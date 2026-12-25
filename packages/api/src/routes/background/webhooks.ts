import { zValidator } from '@hono/zod-validator';
import { Hono, type MiddlewareHandler } from 'hono';
import { secretsMatch, webhookSecret } from '../../auth.ts';
import { monzoWebhookSchema } from '../../bank-jobs/index.ts';
import { HttpStatus } from '../../http-status.ts';
import { logEvent } from '../../log.ts';
import { type AppDependencies, appAddress } from '../context.ts';
import type { JobsOf } from './jobs-of.ts';

/** Logs before the body is checked, so a message in a shape we don't expect still shows up. */
const logWebhook: MiddlewareHandler = async (c, next) => {
  logEvent('webhook', 'Monzo called the webhook', { contentType: c.req.header('content-type') ?? null });
  await next();
  if (c.res.status !== HttpStatus.BadRequest) return;
  logEvent('webhook', 'Monzo’s message wasn’t in the shape expected', { body: await c.req.text() });
};

/**
 * Monzo calls this as each transaction happens, and each time one changes,
 * sending the transaction with it. The secret in the address says whose it is.
 */
export function webhookRoutes(deps: AppDependencies, jobsOf: JobsOf) {
  const personBySecret = async (secret: string) =>
    (await deps.people.list()).find(({ id }) => secretsMatch(secret, webhookSecret(deps.authSecret, id)));
  return new Hono().post('/webhooks/monzo/:secret', logWebhook, zValidator('json', monzoWebhookSchema), async (c) => {
    const person = await personBySecret(c.req.param('secret'));
    if (!person) {
      logEvent('webhook', 'Refused: the secret in the address is wrong (AUTH_SECRET may have changed since it was registered)');
      return c.json({ error: 'Forbidden' }, HttpStatus.Forbidden);
    }
    const { webhook } = await jobsOf(person);
    const answer = await webhook(c.req.valid('json'), appAddress(deps, c));
    return c.json(answer, 'error' in answer ? HttpStatus.ServerError : HttpStatus.Ok);
  });
}
