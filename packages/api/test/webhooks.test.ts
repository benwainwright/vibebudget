import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webhookSecret } from '../src/auth.ts';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;

const SITE = 'https://budget.test';
const hookPath = `/api/webhooks/monzo/${webhookSecret('auth-secret')}`;

describe('Monzo webhooks', () => {
  let m: TestApp;
  let token: string;
  let logs: string[];
  beforeEach(async () => {
    logs = [];
    vi.spyOn(console, 'info').mockImplementation((line: string) => void logs.push(line));
    m = await createTestApp({ providers: ['monzo'], cronSecret: 'cron' });
    const login = await m.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'secret' }),
    });
    token = ((await login.json()) as { token: string }).token;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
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

  const cron = (site: string, headers: Record<string, string> = {}) =>
    m.app.request(`${site}/api/cron/sync`, { headers: { authorization: 'Bearer cron', ...headers } });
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
    expect(moved.webhooks).toEqual([{ accountId, found: [`${SITE}${hookPath}`], removed: [`${SITE}${hookPath}`], added: true }]);
    expect(await registered()).toEqual([`https://moved.test${hookPath}`]);

    // Behind a proxy such as Vercel's the app is reached over http, and the proxy says it came in over https.
    await cron('http://proxied.test', { 'x-forwarded-proto': 'https, http' });
    expect(await registered()).toEqual([`https://proxied.test${hookPath}`]);
    // A proxy saying something else is ignored.
    await cron('https://proxied.test', { 'x-forwarded-proto': 'gopher' });
    expect(await registered()).toEqual([`https://proxied.test${hookPath}`]);

    // Each step is logged, with the secret part of the address hidden.
    expect(logs).toContain(
      `[webhook] Webhook checked (bank linked) {"account":"${accountId}","url":"${SITE}/api/webhooks/monzo/…","alreadyThere":[],"removed":[],"added":true}`,
    );
    expect(logs).toContain(
      '[webhook] Not registering webhooks (daily sync): Monzo can only reach a public https address {"address":"http://budget.test"}',
    );
    expect(logs.join('\n')).not.toContain(webhookSecret('auth-secret'));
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
    expect(logs).toEqual(
      expect.arrayContaining([
        '[webhook] Monzo called the webhook {"contentType":"application/json"}',
        expect.stringMatching(/^\[webhook\] Refused: the secret in the address is wrong/),
        '[webhook] New transaction, syncing the account {"monzoAccount":"acc_mock_monzo","transaction":null,"amount":null,"settled":false}',
        `[webhook] Synced {"account":"${accountId}","imported":1,"error":null}`,
      ]),
    );
  });

  it('syncs again as a transaction changes, until the app has it and once it settles', async () => {
    const accountId = await link();
    const [coffee] = await m.repository.listPending(accountId);
    const id = coffee?.importId as string;
    const event = (type: string, data: Record<string, unknown> = {}) =>
      send({ type, data: { account_id: 'acc_mock_monzo', id, amount: -350, settled: '', ...data } });

    // Already pending in the app, and still pending: nothing to do.
    expect(await (await event('transaction.updated')).json()).toEqual({ ignored: true });
    // Monzo called before its list had it: the sync finds nothing, so the changes that follow sync again.
    expect(await (await event('transaction.created', { id: 'tx_not_listed_yet' })).json()).toEqual({ imported: 0 });
    expect(logs).toContain(`[webhook] Synced {"account":"${accountId}","imported":0,"error":null,"found":null}`);
    expect(await (await event('transaction.updated', { id: 'tx_not_listed_yet' })).json()).toEqual({ imported: 0 });

    // With the payment's details, it's pending in the app straight away, categorised as a sync would.
    const londis = { id: 'tx_londis', amount: -129, created: '2026-12-14T17:13:00Z', description: 'LONDIS', merchant: { name: 'Londis' } };
    await event('transaction.created', { ...londis, created: undefined });
    await event('transaction.created', { ...londis, description: undefined });
    expect(await m.repository.importStatus('tx_londis')).toBeNull();
    expect(await (await event('transaction.created', londis)).json()).toEqual({ imported: 0 });
    expect(logs).toContain(`[webhook] Synced {"account":"${accountId}","imported":0,"error":null,"found":"pending","fromWebhook":true}`);
    expect((await m.call('GET', `/pending?accountId=${accountId}`)).body).toContainEqual(
      expect.objectContaining({ importId: 'tx_londis', date: '2026-12-14', amount: -129, payee: 'Londis' }),
    );
    // Once Monzo lists it, the next sync goes by that.
    expect(await (await event('transaction.updated', londis)).json()).toEqual({ ignored: true });

    // It settles: in the ledger it goes, and later changes are ignored.
    await m.monzoMock.request('/mock/settle', { method: 'POST' });
    expect(await (await event('transaction.updated', { settled: '2026-12-14T13:00:00Z' })).json()).toEqual({ imported: 1 });
    expect(logs).toContain(
      `[webhook] Changed transaction, syncing the account {"monzoAccount":"acc_mock_monzo","transaction":"${id}","amount":-350,"settled":true}`,
    );
    expect(logs).toContain(`[webhook] Synced {"account":"${accountId}","imported":1,"error":null,"found":"booked"}`);
    expect(await (await event('transaction.updated', { settled: '2026-12-14T13:00:00Z' })).json()).toEqual({ ignored: true });
    expect(logs).toContain(
      `[webhook] Ignored: the app already has it {"monzoAccount":"acc_mock_monzo","transaction":"${id}","amount":-350,"settled":true,"status":"booked"}`,
    );

    // Declined payments, card checks and pot moves never come in, so they don't sync.
    for (const data of [
      { decline_reason: 'INSUFFICIENT_FUNDS' },
      { amount: 0 },
      { scheme: 'uk_retail_pot', metadata: { pot_id: 'pot_mock_holiday' } },
    ]) {
      expect(await (await event('transaction.created', { id: 'tx_other', ...data })).json()).toEqual({ ignored: true });
    }
    expect(logs.filter((line) => line.startsWith('[webhook] Ignored: a transaction the app leaves out'))).toHaveLength(3);
  });

  it('logs a message it can’t read', async () => {
    const response = await m.app.request(`${SITE}${hookPath}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"nope":1}',
    });
    expect(response.status).toBe(400);
    await m.app.request(`${SITE}${hookPath}`, { method: 'POST', body: new TextEncoder().encode('plain') });
    expect(logs).toContain('[webhook] Monzo called the webhook {"contentType":null}');
    expect(logs).toContain('[webhook] Monzo’s message wasn’t in the shape expected {"body":"{\\"nope\\":1}"}');
  });

  it('ignores other events and unknown accounts, and has Monzo try again when syncing fails', async () => {
    await link();
    expect(await (await send({ type: 'balance.updated' })).json()).toEqual({ ignored: true });
    expect(await (await send({ type: 'transaction.created', data: {} })).json()).toEqual({ ignored: true });
    expect(await (await send({ type: 'transaction.created', data: { account_id: 'acc_other' } })).json()).toEqual({ ignored: true });

    await m.monzoMock.request('/mock/expire', { method: 'POST' });
    const failed = await send({ type: 'transaction.created', data: { account_id: 'acc_mock_monzo' } });
    // Monzo sends it again when it gets an error.
    expect(failed.status).toBe(500);
    expect(((await failed.json()) as { error: string }).error).toMatch(/re-approve access every 90 days/);
    expect(logs).toEqual(
      expect.arrayContaining([
        '[webhook] Ignored: not about a transaction {"type":"balance.updated","account":null}',
        '[webhook] Ignored: no linked account has that Monzo id {"monzoAccount":"acc_other"}',
        expect.stringMatching(/^\[webhook\] Syncing failed, so Monzo will try again .*re-approve access/),
      ]),
    );
    const daily = (await (await cron(SITE)).json()) as { webhooks: { error?: string }[] };
    expect(daily.webhooks[0]?.error).toMatch(/re-approve access every 90 days/);
    expect(logs).toContainEqual(expect.stringMatching(/^\[webhook\] Couldn’t register the webhook \(daily sync\) .*re-approve access/));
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
    await m.app.request(`${SITE}/api/cron/sync`, { headers: { authorization: 'Bearer cron' } });
    expect(logs).toContain('[webhook] No linked accounts can have webhooks (daily sync)');
  });
});
