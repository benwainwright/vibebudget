import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { webhookSecret } from '../src/auth.ts';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;

const SITE = 'https://budget.test';
const hookPath = `/api/webhooks/monzo/${webhookSecret('auth-secret')}`;

describe('Monzo webhooks', () => {
  let m: TestApp;
  let token: string;
  beforeEach(async () => {
    m = await createTestApp({ providers: ['monzo'], cronSecret: 'cron' });
    const login = await m.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'secret' }),
    });
    token = ((await login.json()) as { token: string }).token;
  });
  afterEach(async () => {
    await m.close();
  });

  /** Links Monzo from the app at `site`, approving access in the (mock) Monzo app. */
  async function link(site = SITE) {
    const started = await m.call('POST', '/bank/links', { institutionId: 'monzo', redirectOrigin: site });
    const url = new URL(started.body.link);
    const callback = new URL((await m.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
    const reference = callback.searchParams.get('state') as string;
    const complete = () =>
      m.app.request(`${site}/api/bank/links/${reference}/complete`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ code: callback.searchParams.get('code') }),
      });
    expect((await complete()).status).toBe(409);
    const completed = await complete();
    expect(completed.status).toBe(200);
    return ((await completed.json()) as { accountIds: string[] }).accountIds[0] as string;
  }

  /** Where the mock Monzo would send webhooks. */
  const registered = async () =>
    ((await (await m.monzoMock.request('/mock/webhooks')).json()) as { webhooks: { url: string }[] }).webhooks.map((hook) => hook.url);

  const cron = (site: string) => m.app.request(`${site}/api/cron/sync`, { headers: { authorization: 'Bearer cron' } });
  const send = (body: unknown, path = hookPath) =>
    m.app.request(`${SITE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('registers a webhook when Monzo is linked, and keeps it at the app’s address every day', async () => {
    const accountId = await link();
    expect(await registered()).toEqual([`${SITE}${hookPath}`]);

    // Monzo can't reach an app on localhost or plain http, so nothing changes from there.
    for (const site of ['http://budget.test', 'https://localhost:5173', 'https://127.0.0.1']) {
      expect(((await (await cron(site)).json()) as { webhooks: unknown[] }).webhooks).toEqual([]);
    }
    expect(await registered()).toEqual([`${SITE}${hookPath}`]);

    // The daily sync moves it if the app's address changes.
    const moved = (await (await cron('https://moved.test')).json()) as { webhooks: unknown[] };
    expect(moved.webhooks).toEqual([{ accountId }]);
    expect(await registered()).toEqual([`https://moved.test${hookPath}`]);
  });

  it('syncs the account as soon as Monzo says a transaction happened', async () => {
    const accountId = await link();
    await m.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '-7.50', name: 'Cinema' }),
    });
    expect((await send({ type: 'transaction.created', data: { account_id: 'acc_mock_monzo' } }, '/api/webhooks/monzo/wrong')).status).toBe(
      403,
    );
    const response = await send({ type: 'transaction.created', data: { account_id: 'acc_mock_monzo' } });
    expect(await response.json()).toEqual({ imported: 1 });
    const payees = (await m.call('GET', `/transactions?accountId=${accountId}`)).body.items.map((item: { payee: string }) => item.payee);
    expect(payees).toContain('Cinema');
    // A repeat brings in nothing new.
    expect(await (await send({ type: 'transaction.created', data: { account_id: 'acc_mock_monzo' } })).json()).toEqual({ imported: 0 });
  });

  it('ignores other events and unknown accounts, and leaves failures to the daily sync', async () => {
    await link();
    expect(await (await send({ type: 'balance.updated' })).json()).toEqual({ ignored: true });
    expect(await (await send({ type: 'transaction.created', data: {} })).json()).toEqual({ ignored: true });
    expect(await (await send({ type: 'transaction.created', data: { account_id: 'acc_other' } })).json()).toEqual({ ignored: true });

    await m.monzoMock.request('/mock/expire', { method: 'POST' });
    const failed = await send({ type: 'transaction.created', data: { account_id: 'acc_mock_monzo' } });
    expect(failed.status).toBe(200);
    expect(((await failed.json()) as { error: string }).error).toMatch(/re-approve access every 90 days/);
    const daily = (await (await cron(SITE)).json()) as { webhooks: { error?: string }[] };
    expect(daily.webhooks[0]?.error).toMatch(/re-approve access every 90 days/);
  });

  it('skips accounts whose bank has no webhooks', async () => {
    await m.repository.createBankLink({
      id: 'gc-link',
      provider: 'gocardless',
      requisitionId: 'req',
      institutionId: 'MOCK_BANK',
      institutionName: 'Mock Bank',
      status: 'linked',
      historyDays: 90,
      accessExpiresAt: '2027-03-14T12:00:00.000Z',
    });
    await m.repository.createLinkedAccount({ name: 'Elsewhere', currency: 'GBP', bankLinkId: 'gc-link', externalId: 'gc-acc' });
    expect(await m.bank.ensureWebhooks(`${SITE}${hookPath}`)).toEqual([]);
  });
});
