import { afterEach, describe, expect, it, vi } from 'vitest';
import { OWNER_ID, webhookSecret } from '#src/auth.ts';
import { ownersReport } from '#test/support/owners-report.ts';
import { createTestApp } from '#test/support/test-app.ts';
import {
  cron,
  hookPath,
  link,
  monzoApp,
  registered,
  seeded,
  SITE,
} from '#test/support/webhooks-fixtures.ts';

describe('Monzo webhooks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('registers a webhook when Monzo is linked, and keeps it at the app’s address every day', async () => {
    const accountId = await link();
    expect(await registered()).toEqual([`${SITE}${hookPath}`]);

    for (const site of ['http://budget.test', 'https://localhost:5173', 'https://127.0.0.1']) {
      expect(await ownersReport<{ webhooks: unknown[] }>(await cron(site))).toHaveProperty(
        'webhooks',
        [],
      );
    }
    expect(await registered()).toEqual([`${SITE}${hookPath}`]);

    const moved = await ownersReport<{ webhooks: unknown[] }>(await cron('https://moved.test'));
    expect(moved.webhooks).toEqual([
      { accountId, found: [`${SITE}${hookPath}`], removed: [`${SITE}${hookPath}`], added: true },
    ]);
    expect(await registered()).toEqual([`https://moved.test${hookPath}`]);

    await cron('http://proxied.test', { 'x-forwarded-proto': 'https, http' });
    expect(await registered()).toEqual([`https://proxied.test${hookPath}`]);
    await cron('https://proxied.test', { 'x-forwarded-proto': 'gopher' });
    expect(await registered()).toEqual([`https://proxied.test${hookPath}`]);

    expect(seeded.logs).toContain(
      `[webhook] Webhook checked (bank linked) {"account":"${accountId}","url":"${SITE}/api/webhooks/monzo/…","alreadyThere":[],"removed":[],"added":true}`,
    );
    expect(seeded.logs).toContain(
      '[webhook] Not registering webhooks (daily sync): Monzo can only reach a public https address {"address":"http://budget.test"}',
    );
    expect(seeded.logs.join('\n')).not.toContain(webhookSecret('auth-secret', OWNER_ID));
  });

  it('keeps the webhook at the app’s lasting address, whichever address the sync came in at', async () => {
    Object.assign(
      monzoApp,
      await createTestApp({ cronSecret: 'cron', publicUrl: 'https://lasting.test' }),
    );
    await link('https://deployment-1.test');
    expect(await registered()).toEqual([`https://lasting.test${hookPath}`]);
    await cron('https://deployment-2.test');
    expect(await registered()).toEqual([`https://lasting.test${hookPath}`]);
    expect(await monzoApp.call.status('POST', '/bank/sync')).toBe(200);
    expect(await registered()).toEqual([`https://lasting.test${hookPath}`]);
    expect(seeded.logs).toContainEqual(
      expect.stringMatching(/^\[webhook\] Webhook checked \(sync\)/),
    );
  });

  it('has none to register without a linked account', async () => {
    await monzoApp.app.request(`${SITE}/api/cron/sync`, {
      headers: { authorization: 'Bearer cron' },
    });
    expect(seeded.logs).toContain('[webhook] No linked accounts to have webhooks (daily sync)');
  });
});
