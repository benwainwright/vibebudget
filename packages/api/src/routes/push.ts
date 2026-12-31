import { declareResponseEtag } from '#src/app/answer-not-modified.ts';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { deriveVapidKeys } from '#src/warnings/push-sender.ts';
import type { AppContext } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

const MAX_ENDPOINT_LENGTH = 2000;
const MAX_KEY_LENGTH = 200;
const MAX_AUTH_LENGTH = 100;

const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(MAX_ENDPOINT_LENGTH),
  keys: z.object({ p256dh: z.string().min(1).max(MAX_KEY_LENGTH), auth: z.string().min(1).max(MAX_AUTH_LENGTH) }),
});

export function createPushRoutes({ deps, warnings }: AppContext) {
  return new Hono()
    .get('/push/key', declareResponseEtag, (request) =>
      request.json({ publicKey: deriveVapidKeys(deps.authSecret).publicKey }, HttpStatus.Ok),
    )

    .post('/push/subscriptions', zValidator('json', pushSubscriptionSchema), async (request) => {
      await warnings.subscribe(request.req.valid('json'));
      return request.json({ ok: true }, HttpStatus.Created);
    })

    .delete('/push/subscriptions', zValidator('json', pushSubscriptionSchema.pick({ endpoint: true })), async (request) => {
      await warnings.unsubscribe(request.req.valid('json').endpoint);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
