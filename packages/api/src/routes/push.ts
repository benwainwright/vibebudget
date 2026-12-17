import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { vapidKeys } from '../warnings.ts';
import { type AppContext } from './context.ts';

/** A browser's push subscription, as PushSubscription.toJSON() gives it. */
const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** Push notifications, for when a warning on the home page turns red. */
export function pushRoutes({ deps, warnings }: AppContext) {
  return (
    new Hono()
      // Push notifications, for when a warning on the home page turns red.
      .get('/push/key', (c) => c.json({ publicKey: vapidKeys(deps.authSecret).publicKey }, 200))

      .post('/push/subscriptions', zValidator('json', pushSubscriptionSchema), async (c) => {
        await warnings.subscribe(c.req.valid('json'));
        return c.json({ ok: true }, 201);
      })

      .delete('/push/subscriptions', zValidator('json', pushSubscriptionSchema.pick({ endpoint: true })), async (c) => {
        await warnings.unsubscribe(c.req.valid('json').endpoint);
        return c.json({ ok: true }, 200);
      })
  );
}
