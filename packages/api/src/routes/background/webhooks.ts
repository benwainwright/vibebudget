import { zValidator } from '@hono/zod-validator';
import { Hono, type MiddlewareHandler } from 'hono';
import { areSecretsEqual, webhookSecret } from '#src/auth.ts';
import { monzoWebhookSchema } from '#src/bank-jobs/webhook-message.ts';
import { HttpStatus } from '#src/http-status.ts';
import { logEvent } from '#src/log.ts';
import { type AppDependencies, appAddress } from '#src/routes/context.ts';
import type { JobsOf } from './jobs-of.ts';

const logWebhook: MiddlewareHandler = async (request, next) => {
  logEvent({
    area: 'webhook',
    message: 'Monzo called the webhook',
    details: { contentType: request.req.header('content-type') ?? null },
  });
  await next();
  if (request.res.status !== HttpStatus.BadRequest) {
    return;
  }
  logEvent({
    area: 'webhook',
    message: 'Monzo’s message wasn’t in the shape expected',
    details: { body: await request.req.text() },
  });
};

export function webhookRoutes(dependencies: AppDependencies, jobsOf: JobsOf) {
  const personBySecret = async (secret: string) => {
    const people = await dependencies.people.list();
    return people.find(({ id }) =>
      areSecretsEqual(secret, webhookSecret(dependencies.authSecret, id)),
    );
  };
  return new Hono().post(
    '/webhooks/monzo/:secret',
    logWebhook,
    zValidator('json', monzoWebhookSchema),
    async (request) => {
      const person = await personBySecret(request.req.param('secret'));
      if (!person) {
        logEvent({
          area: 'webhook',
          message:
            'Refused: the secret in the address is wrong (AUTH_SECRET may have changed since it was registered)',
        });
        return request.json({ error: 'Forbidden' }, HttpStatus.Forbidden);
      }
      const { webhook } = await jobsOf(person);
      const answer = await webhook(request.req.valid('json'), appAddress(dependencies, request));
      return request.json(answer, 'error' in answer ? HttpStatus.ServerError : HttpStatus.Ok);
    },
  );
}
