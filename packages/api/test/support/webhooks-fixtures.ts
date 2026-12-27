import { expect } from 'vitest';
import { OWNER_ID, webhookSecret } from '#src/auth.ts';
import { captureLog } from './captured-log.ts';
import { perTest } from './per-test.ts';
import { createTestApp } from './test-app.ts';

export const SITE = 'https://budget.test';

export const hookPath = `/api/webhooks/monzo/${webhookSecret('auth-secret', OWNER_ID)}`;

export const pot = (potId: string) => ({
  description: potId,
  scheme: 'uk_retail_pot',
  metadata: { pot_id: potId },
});

export const monzoApp = perTest(() => createTestApp({ cronSecret: 'cron' }));

export const seeded = perTest(() => ({ logs: captureLog() }));

export async function link(site = SITE) {
  const started = await monzoApp.call('POST', '/bank/links', { redirectOrigin: site });
  const url = new URL(started.body.link);
  const { headers } = await monzoApp.monzoMock.request(`${url.pathname}${url.search}`);
  const callback = new URL(headers.get('location') as string);
  const reference = callback.searchParams.get('state') as string;
  const complete = () =>
    monzoApp.app.request(`${site}/api/bank/links/${reference}/complete`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${monzoApp.call.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ code: callback.searchParams.get('code') }),
    });
  expect(await complete()).toHaveProperty('status', 409);
  const completed = await complete();
  expect(completed.status).toBe(200);
  return ((await completed.json()) as { accountIds: string[] }).accountIds[0] as string;
}

export const registered = async () => {
  const requestResult = await monzoApp.monzoMock.request('/mock/webhooks');
  return ((await requestResult.json()) as { webhooks: { url: string }[] }).webhooks.map(
    (hook) => hook.url,
  );
};

export const cron = (site: string, headers: Record<string, string> = {}) =>
  monzoApp.app.request(`${site}/api/cron/sync`, {
    headers: { authorization: 'Bearer cron', ...headers },
  });

export const send = (body: unknown, path = hookPath) =>
  monzoApp.app.request(`${SITE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
