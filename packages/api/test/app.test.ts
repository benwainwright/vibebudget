import { describe, expect, it, vi } from 'vitest';
import { log } from '#src/log.ts';
import { testApp } from './support/app-fixtures.ts';
import { errorIn } from './support/call-api.ts';
import { ownersReport } from './support/owners-report.ts';
import { createTestApp } from './support/test-app.ts';

describe('auth', () => {
  it('serves health checks without signing in', async () => {
    const response = await testApp.app.request('/api/health');
    expect(await response.json()).toEqual({ ok: true });
  });

  it('rejects a wrong password', async () => {
    const response = await testApp.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'nope' }),
    });
    expect(response.status).toBe(401);
  });

  it('requires a session for everything else', async () => {
    expect(await testApp.app.request('/api/accounts')).toHaveProperty('status', 401);
    expect(
      await testApp.app.request('/api/accounts', { headers: { authorization: 'Bearer junk' } }),
    ).toHaveProperty('status', 401);
    expect(
      await testApp.app.request('/api/accounts', { headers: { authorization: 'junk' } }),
    ).toHaveProperty('status', 401);
  });
});

describe('syncing in the background, and errors', () => {
  it('runs the daily sync from Vercel Cron with the cron secret', async () => {
    expect(await testApp.app.request('/api/cron/sync')).toHaveProperty('status', 403);
    expect(
      await testApp.app.request('/api/cron/sync', { headers: { authorization: 'Bearer wrong' } }),
    ).toHaveProperty('status', 403);
    const response = await testApp.app.request('/api/cron/sync', {
      headers: { authorization: 'Bearer cron-secret' },
    });
    expect(await ownersReport(response)).toEqual({
      results: [],
      pots: { live: false, plan: null, made: [] },
      webhooks: [],
      warned: [],
    });
  });

  it('returns 404 for unknown links and accounts', async () => {
    expect(await testApp.call.status('POST', '/bank/links/missing/complete', {})).toBe(404);
    expect(await testApp.call.status('POST', '/accounts/missing/sync')).toBe(404);
  });

  it('turns unexpected errors into a 500', async () => {
    vi.spyOn(testApp.repository.accounts, 'listAccounts').mockRejectedValueOnce(new Error('boom'));
    const error = vi.spyOn(log, 'error').mockImplementationOnce(() => undefined);
    expect(await testApp.call('GET', '/accounts')).toEqual({
      status: 500,
      body: { error: 'Something went wrong' },
    });
    expect(error).toHaveBeenCalledWith(new Error('boom'));
  });
});

describe('without Monzo set up', () => {
  it('explains that syncing is off', async () => {
    const app = await createTestApp({ monzo: false });
    expect(await app.call('GET', '/bank/status')).toHaveProperty('body', { enabled: false });
    const response = await app.call('POST', '/bank/links', { redirectOrigin: 'http://x.test' });
    expect(response.status).toBe(400);
    expect(errorIn(response)).toMatch(/MONZO_CLIENT_ID/);
  });

  it('skips the cron sync', async () => {
    const app = await createTestApp({ monzo: false, cronSecret: 'c' });
    const response = await app.app.request('/api/cron/sync', {
      headers: { authorization: 'Bearer c' },
    });
    expect(await ownersReport(response)).toEqual({ results: [] });
  });
});
