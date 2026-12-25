import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { vapidKeys } from '../warnings/index.ts';
import type { AppContext } from './context.ts';
import { HttpStatus } from '../http-status.ts';

const MAX_ENDPOINT_LENGTH = 2000;
const MAX_KEY_LENGTH = 200;
const MAX_AUTH_LENGTH = 100;

/** A browser's push subscription, as PushSubscription.toJSON() gives it. */
const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(MAX_ENDPOINT_LENGTH),
  keys: z.object({ p256dh: z.string().min(1).max(MAX_KEY_LENGTH), auth: z.string().min(1).max(MAX_AUTH_LENGTH) }),
});

/** Push notifications, for when a warning on the home page turns red. */
export function pushRoutes({ deps, warnings }: AppContext) {
  return new Hono()
    .get('/push/key', (c) => c.json({ publicKey: vapidKeys(deps.authSecret).publicKey }, HttpStatus.Ok))

    .post('/push/subscriptions', zValidator('json', pushSubscriptionSchema), async (c) => {
      await warnings.subscribe(c.req.valid('json'));
      return c.json({ ok: true }, HttpStatus.Created);
    })

    .delete('/push/subscriptions', zValidator('json', pushSubscriptionSchema.pick({ endpoint: true })), async (c) => {
      await warnings.unsubscribe(c.req.valid('json').endpoint);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
