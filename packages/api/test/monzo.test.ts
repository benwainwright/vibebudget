import { valueIfKnown } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { ApprovalPendingError, ReconnectRequiredError } from '../src/errors.ts';
import { MonzoClient } from '../src/monzo/client.ts';
import { MonzoError } from '../src/monzo/monzo-error.ts';
import type { MonzoTransaction } from '../src/monzo/types.ts';
import { accountName, isBooked, isPending, mapTransaction, isPotTransfer } from '../src/monzo/mapping.ts';
import { createMonzoMock } from '../src/monzo/mock-bank/index.ts';
import { MonzoProvider } from '../src/monzo/provider.ts';
import { EncryptedTokenStore, type OAuthTokens, type TokenStore } from '../src/token-store.ts';
import { mockMonzo, NOW } from './helpers.ts';

const tx = (overrides: Partial<MonzoTransaction> = {}): MonzoTransaction => ({
  id: 'tx_1',
  created: '2026-12-10T09:30:00.000Z',
  amount: -1250,
  currency: 'GBP',
  description: 'SHOP 123 LONDON',
  settled: '2026-12-11T00:00:00.000Z',
  ...overrides,
});

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'content-type': 'application/json' } });

function memoryStore(initial: Record<string, OAuthTokens> = {}): TokenStore & { data: Record<string, OAuthTokens> } {
  const data = { ...initial };
  return {
    data,
    load: async (linkId) => valueIfKnown(data, linkId) ?? null,
    save: async (linkId, tokens) => {
      data[linkId] = tokens;
    },
  };
}

const tokens = (overrides: Partial<OAuthTokens> = {}): OAuthTokens => ({
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: NOW.getTime() + 3_600_000,
  userId: 'user_1',
  ...overrides,
});

describe('Monzo mapping', () => {
  it('imports settled transactions only', () => {
    expect(isBooked(tx())).toBe(true);
    expect(isBooked(tx({ settled: '' }))).toBe(false);
    expect(isBooked(tx({ settled: null }))).toBe(false);
    expect(isBooked(tx({ decline_reason: 'INSUFFICIENT_FUNDS' }))).toBe(false);
    expect(isBooked(tx({ amount: 0 }))).toBe(false);
    expect(isPending(tx({ settled: '' }))).toBe(true);
    expect(isPending(tx({ settled: '', decline_reason: 'OTHER' }))).toBe(false);
    expect(isPending(tx())).toBe(false);
  });

  it('names the payee after the merchant, the counterparty or the description', () => {
    expect(mapTransaction(tx({ merchant: { name: 'Shop' }, notes: 'birthday' }))).toEqual({
      importId: 'tx_1',
      date: '2026-12-10',
      amount: -1250,
      payee: 'Shop',
      memo: 'birthday',
    });
    expect(mapTransaction(tx({ merchant: 'merch_1', counterparty: { name: 'Sam' } })).payee).toBe('Sam');
    expect(mapTransaction(tx({ merchant: { name: null }, counterparty: { name: '' } })).payee).toBe('SHOP 123 LONDON');
    expect(mapTransaction(tx({ merchant: null, counterparty: null, notes: null })).memo).toBe('');
    expect(isPotTransfer(tx({ scheme: 'uk_retail_pot', metadata: { pot_id: 'pot_1' } }))).toBe(true);
    expect(isPotTransfer(tx({ description: 'pot_1', metadata: { pot_id: 'pot_1' } }))).toBe(true);
    expect(isPotTransfer(tx({ metadata: {} }))).toBe(false);
    const bill = tx({ scheme: 'bacs', description: 'WATER CO', metadata: { pot_id: 'pot_1' } });
    expect(isPotTransfer(bill)).toBe(false);
    expect(mapTransaction(bill).potId).toBe('pot_1');
  });

  it('dates a payment by the day it was here, not in UTC', () => {
    expect(mapTransaction(tx({ created: '2026-06-30T23:30:00.000Z' })).date).toBe('2026-07-01');
    expect(mapTransaction(tx({ created: '2026-06-30T22:30:00.000Z' })).date).toBe('2026-06-30');
    expect(mapTransaction(tx({ created: '2026-12-31T23:30:00.000Z' })).date).toBe('2026-12-31');
  });

  it('names accounts by type and the end of the account number', () => {
    expect(accountName({ id: 'a', description: '', created: '', type: 'uk_retail', account_number: '12345678' })).toBe(
      'Monzo Current Account ••5678',
    );
    expect(accountName({ id: 'a', description: '', created: '', type: 'uk_retail_joint' })).toBe('Monzo Joint Account');
  });
});

describe('MonzoClient', () => {
  it('builds the sign-in URL and uses Monzo’s real URLs by default', async () => {
    const fetch = vi.fn(async () => json({ accounts: [], transactions: [] }));
    const client = new MonzoClient({ clientId: 'cid', clientSecret: 'secret', fetch });
    expect(
      await client.transactions({ accessToken: 'token', accountId: 'acc', since: new Date(Date.now() + 2 * 86_400_000).toISOString() }),
    ).toEqual([]);
    const url = new URL(client.authorizeUrl({ redirectUri: 'https://app.test/bank/callback', state: 'ref-1' }));
    expect(url.origin).toBe('https://auth.monzo.com');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'cid',
      redirect_uri: 'https://app.test/bank/callback',
      response_type: 'code',
      state: 'ref-1',
    });
    await client.accounts('token');
    expect(fetch).toHaveBeenCalledWith('https://api.monzo.com/accounts?', expect.objectContaining({ method: 'GET' }));
    expect(new MonzoClient({ clientId: 'c', clientSecret: 's' })).toBeInstanceOf(MonzoClient);
  });

  it('sends the client secret with token requests', async () => {
    const fetch = vi.fn(async () => json({ access_token: 'a', refresh_token: 'r', expires_in: 60, user_id: 'u' }));
    const client = new MonzoClient({ clientId: 'cid', clientSecret: 'secret', apiUrl: 'http://monzo.test', fetch });
    await client.refresh('r1');
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(Object.fromEntries(new URLSearchParams(init.body as string))).toEqual({
      client_id: 'cid',
      client_secret: 'secret',
      grant_type: 'refresh_token',
      refresh_token: 'r1',
    });
  });

  const now = () => Date.parse('2015-06-01T00:00:00Z');

  it('follows pages of 100 transactions', async () => {
    const page = (start: number, count: number) =>
      Array.from({ length: count }, (_item, index) => tx({ id: `tx_${String(start + index)}` }));
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ transactions: page(0, 100) }))
      .mockResolvedValueOnce(json({ transactions: page(100, 100) }))
      .mockResolvedValueOnce(json({ transactions: [] }));
    const client = new MonzoClient({ clientId: 'c', clientSecret: 's', apiUrl: 'http://monzo.test/', fetch, now });
    const all = await client.transactions({ accessToken: 'token', accountId: 'acc', since: '2015-01-01T00:00:00Z' });
    expect(all).toHaveLength(200);
    const urls = fetch.mock.calls.map(([url]) => new URL(url as string));
    expect(urls.map((url) => url.searchParams.get('since'))).toEqual(['2015-01-01T00:00:00.000Z', 'tx_99', 'tx_199']);
    expect(urls.map((url) => url.searchParams.get('before'))).toEqual(new Array(3).fill('2015-06-02T00:00:00.000Z'));
    expect(urls[0]?.searchParams.get('expand[]')).toBe('merchant');
  });

  it('fetches long histories in windows of under a year, as Monzo requires', async () => {
    const fetch = vi.fn(async (_url: string | URL | Request) => json({ transactions: [tx()] }));
    const now = () => Date.parse('2026-01-01T00:00:00Z');
    const client = new MonzoClient({ clientId: 'c', clientSecret: 's', apiUrl: 'http://monzo.test', fetch, now });
    expect(await client.transactions({ accessToken: 'token', accountId: 'acc', since: '2024-01-01T00:00:00Z' })).toHaveLength(3);
    const windows = fetch.mock.calls.map(([url]) => {
      const parameters = new URL(String(url)).searchParams;
      return [parameters.get('since'), parameters.get('before')];
    });
    expect(windows).toEqual([
      ['2024-01-01T00:00:00.000Z', '2024-12-26T00:00:00.000Z'],
      ['2024-12-26T00:00:00.000Z', '2025-12-21T00:00:00.000Z'],
      ['2025-12-21T00:00:00.000Z', '2026-01-02T00:00:00.000Z'],
    ]);
    for (const [since, before] of windows) {
      expect(Date.parse(before as string) - Date.parse(since as string)).toBeLessThan(8760 * 3_600_000);
    }
    expect(await client.transactions({ accessToken: 'token', accountId: 'acc', since: '2026-01-02T00:00:00Z' })).toEqual([]);
  });

  it('explains errors', async () => {
    expect(new MonzoError(403, '{"code":"forbidden.insufficient_permissions"}').code).toBe('forbidden.insufficient_permissions');
    expect(new MonzoError(500, 'oops').code).toBeUndefined();
    expect(new MonzoError(429, '{}').message).toMatch(/rate limit/);
  });
});

const now = () => NOW.getTime();

describe('MonzoProvider', () => {
  it('refreshes a rejected access token once', async () => {
    const { client } = mockMonzo();
    const store = memoryStore({ link: tokens({ accessToken: 'stale' }) });
    const provider = new MonzoProvider({ client, tokens: store, now });
    vi.spyOn(client, 'refresh').mockResolvedValueOnce({ access_token: 'fresh', refresh_token: 'r2', expires_in: 60, user_id: 'u' });
    const accounts = vi
      .spyOn(client, 'accounts')
      .mockRejectedValueOnce(new MonzoError(401, '{}'))
      .mockResolvedValueOnce([{ id: 'acc_1', description: 'user_1', created: '2020-01-01T00:00:00Z' }]);
    await expect(provider.completeLink({ reference: 'link', externalId: 'x', code: undefined })).resolves.toEqual({
      externalId: 'user_1',
      accounts: [{ externalId: 'acc_1', name: 'Monzo Current Account', currency: 'GBP' }],
    });
    expect(accounts).toHaveBeenLastCalledWith('fresh');
    expect(store.data['link']?.refreshToken).toBe('r2');
  });

  it('asks you to reconnect when tokens are missing or can no longer be refreshed', async () => {
    const { client } = mockMonzo();
    const store = memoryStore({ old: tokens({ expiresAt: 0 }) });
    const provider = new MonzoProvider({ client, tokens: store, now });
    await expect(provider.read({ accountId: 'acc', dateFrom: undefined, linkId: 'missing' })).rejects.toBeInstanceOf(
      ReconnectRequiredError,
    );
    vi.spyOn(client, 'refresh').mockRejectedValueOnce(new MonzoError(401, '{}'));
    await expect(provider.read({ accountId: 'acc', dateFrom: undefined, linkId: 'old' })).rejects.toThrow(/access has ended/);
    vi.spyOn(client, 'refresh').mockRejectedValueOnce(new MonzoError(500, 'down'));
    await expect(provider.read({ accountId: 'acc', dateFrom: undefined, linkId: 'old' })).rejects.toBeInstanceOf(MonzoError);
  });

  it('passes other errors through', async () => {
    const { client } = mockMonzo();
    const provider = new MonzoProvider({ client, tokens: memoryStore({ link: tokens() }), now });
    vi.spyOn(client, 'accounts').mockRejectedValueOnce(new MonzoError(500, 'down'));
    await expect(provider.completeLink({ reference: 'link', externalId: 'x', code: undefined })).rejects.toBeInstanceOf(MonzoError);
    vi.spyOn(client, 'transactions').mockRejectedValueOnce(new MonzoError(500, 'down'));
    await expect(provider.read({ accountId: 'acc', dateFrom: '2026-12-01', linkId: 'link' })).rejects.toBeInstanceOf(MonzoError);
    vi.spyOn(client, 'accounts').mockRejectedValueOnce(new MonzoError(403, '{}'));
    await expect(provider.completeLink({ reference: 'link', externalId: 'x', code: undefined })).rejects.toBeInstanceOf(
      ApprovalPendingError,
    );
  });

  it('works out the settled balance from the same list of transactions, since the day asked for', async () => {
    const { client } = mockMonzo();
    const provider = new MonzoProvider({ client, tokens: memoryStore({ link: tokens() }), now });
    vi.spyOn(client, 'balance').mockResolvedValueOnce({ balance: 10_000, currency: 'GBP' });
    const transactions = vi.spyOn(client, 'transactions').mockResolvedValueOnce([
      tx({ settled: '', amount: -500 }),
      tx({ settled: '', amount: 21_598 }),
      tx({ settled: '2026-12-19T09:00:00Z', amount: 14 }),
      tx({
        created: NOW.toISOString(),
        scheme: 'uk_retail_pot',
        metadata: { pot_id: 'pot_1' },
        settled: '2026-12-19T09:00:00Z',
        amount: 300,
      }),
      tx({ created: NOW.toISOString(), scheme: 'uk_retail_pot', metadata: { pot_id: 'pot_1' }, settled: undefined, amount: 50 }),
      tx({ amount: -200 }),
    ]);
    expect((await provider.read({ accountId: 'acc', dateFrom: '2026-12-07', linkId: 'link' })).balance).toBe(10_814);
    expect(transactions.mock.calls).toEqual([[{ accessToken: 'access', accountId: 'acc', since: '2026-12-07T00:00:00Z' }]]);
  });

  it('books payments that never settled once they’ve been pending longer than the pending list looks back', async () => {
    const { client } = mockMonzo();
    const provider = new MonzoProvider({ client, tokens: memoryStore({ link: tokens() }), now });
    vi.spyOn(client, 'balance').mockResolvedValueOnce({ balance: 0, currency: 'GBP' });
    vi.spyOn(client, 'transactions').mockResolvedValueOnce([
      tx({ id: 'stuck', settled: '', created: '2026-11-20T09:00:00.000Z', amount: -997 }),
      tx({ id: 'recent', settled: '', created: '2026-12-10T09:00:00.000Z', amount: -500 }),
      tx({ id: 'declined', settled: '', created: '2026-11-20T09:00:00.000Z', decline_reason: 'INSUFFICIENT_FUNDS' }),
      tx({ id: 'check', settled: '', created: '2026-11-20T09:00:00.000Z', amount: 0 }),
      tx({ id: 'pot', settled: '', created: '2026-11-20T09:00:00.000Z', scheme: 'uk_retail_pot', metadata: { pot_id: 'pot_1' } }),
      tx({ id: 'done' }),
    ]);
    const read = await provider.read({ accountId: 'acc', dateFrom: '2026-11-01', linkId: 'link' });
    expect(read.transactions.map((item) => item.importId)).toEqual(['stuck', 'done']);
    expect(read.pending?.map((item) => item.importId)).toEqual(['recent']);
  });

  it('lists pending card payments, but not card checks, pot moves or settled ones', async () => {
    const { client } = mockMonzo();
    const provider = new MonzoProvider({ client, tokens: memoryStore({ link: tokens() }), now });
    vi.spyOn(client, 'balance').mockResolvedValueOnce({ balance: 0, currency: 'GBP' });
    vi.spyOn(client, 'transactions').mockResolvedValueOnce([
      tx({ id: 'waiting', settled: '', amount: -500 }),
      tx({ id: 'check', settled: '', amount: 0 }),
      tx({ id: 'pot', settled: '', amount: -100, scheme: 'uk_retail_pot', metadata: { pot_id: 'pot_1' } }),
      tx({ id: 'done', amount: -200 }),
    ]);
    expect(
      (await provider.read({ accountId: 'acc', dateFrom: '2026-12-01', linkId: 'link' })).pending?.map((item) => item.importId),
    ).toEqual(['waiting']);
  });

  it('keeps its tokens, so only the first call reads them from the database', async () => {
    const { client } = mockMonzo();
    const store = memoryStore({ link: tokens() });
    const load = vi.spyOn(store, 'load');
    vi.spyOn(client, 'pots').mockResolvedValue([]);
    const provider = new MonzoProvider({ client, tokens: store, now });
    await provider.pots('acc', 'link');
    await provider.pots('acc', 'link');
    expect(load).toHaveBeenCalledOnce();
  });

  it('refreshes its tokens once for calls made together, as Monzo takes a refresh token only once', async () => {
    const { client } = mockMonzo();
    const store = memoryStore({ link: tokens({ accessToken: 'old', expiresAt: 0 }) });
    const provider = new MonzoProvider({ client, tokens: store, now });
    const refresh = vi
      .spyOn(client, 'refresh')
      .mockResolvedValue({ access_token: 'fresh', refresh_token: 'r2', expires_in: 3600, user_id: 'u' });
    const pots = vi.spyOn(client, 'pots').mockResolvedValue([]);
    await Promise.all([provider.pots('one', 'link'), provider.pots('two', 'link')]);
    expect(refresh).toHaveBeenCalledOnce();
    expect(pots.mock.calls.map(([token]) => token)).toEqual(['fresh', 'fresh']);
  });

  it('takes up tokens that another copy of the app has refreshed', async () => {
    const { client } = mockMonzo();
    const store = memoryStore({ link: tokens() });
    const provider = new MonzoProvider({ client, tokens: store, now });
    const pots = vi.spyOn(client, 'pots').mockResolvedValue([]);
    await provider.pots('acc', 'link');
    store.data['link'] = tokens({ accessToken: 'theirs', refreshToken: 'r2' });
    const refresh = vi.spyOn(client, 'refresh');
    pots.mockRejectedValueOnce(new MonzoError(401, '{}'));
    await provider.pots('acc', 'link');
    expect(pots).toHaveBeenLastCalledWith('theirs', 'acc');
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('EncryptedTokenStore', () => {
  it('encrypts tokens and can’t read them with a different secret', async () => {
    const rows = new Map<string, string>();
    const repository = {
      getBankToken: async (id: string) => rows.get(id) ?? null,
      saveBankToken: async (id: string, encrypted: string) => {
        rows.set(id, encrypted);
      },
    };
    const store = new EncryptedTokenStore(repository, 'secret-1');
    await store.save('link', tokens());
    expect(rows.get('link')).not.toContain('access');
    expect(await store.load('link')).toEqual(tokens());
    expect(await new EncryptedTokenStore(repository, 'secret-2').load('link')).toBeNull();
    expect(await store.load('other')).toBeNull();
  });
});

describe('Monzo mock', () => {
  it('dates its transactions from today by default', async () => {
    expect((await createMonzoMock().request('/accounts')).status).toBe(401);
  });

  it('refuses bad tokens and grants, and pages transactions', async () => {
    const { bank } = mockMonzo();
    const form = (body: Record<string, string>) =>
      bank.request('/oauth2/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(body).toString(),
      });
    expect((await form({ grant_type: 'authorization_code', code: 'nope' })).status).toBe(400);
    expect((await form({ grant_type: 'refresh_token', refresh_token: 'nope' })).status).toBe(400);
    expect((await bank.request('/accounts')).status).toBe(401);

    const signIn = await bank.request('/auth?redirect_uri=http://app.test/cb&state=s');
    const code = new URL(signIn.headers.get('location') as string).searchParams.get('code') as string;
    const { access_token } = (await (await form({ grant_type: 'authorization_code', code })).json()) as { access_token: string };
    const headers = { authorization: `Bearer ${access_token}` };
    expect((await bank.request('/balance', { headers })).status).toBe(403);
    await bank.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '12.00', name: 'Refund' }),
    });
    const all = (await (await bank.request('/transactions?account_id=acc', { headers })).json()) as {
      transactions: MonzoTransaction[];
    };
    expect(all.transactions).toHaveLength(7);
    const after = (await (
      await bank.request(`/transactions?account_id=acc&since=${String(all.transactions[4]?.id)}&limit=1`, { headers })
    ).json()) as { transactions: MonzoTransaction[] };
    expect(after.transactions.map((transaction) => transaction.id)).toEqual([all.transactions[5]?.id]);
  });

  it('keeps one webhook at the address given, leaving webhooks it didn’t make alone', async () => {
    const { client } = mockMonzo();
    const provider = new MonzoProvider({ client, tokens: memoryStore({ link: tokens() }), now: () => NOW.getTime() });
    const listed = vi.spyOn(client, 'webhooks').mockResolvedValueOnce([
      { id: 'old', account_id: 'acc', url: 'https://old.test/api/webhooks/monzo/abc' },
      { id: 'theirs', account_id: 'acc', url: 'https://ifttt.test/hook' },
      { id: 'current', account_id: 'acc', url: 'https://new.test/api/webhooks/monzo/abc' },
    ]);
    const removed = vi.spyOn(client, 'deleteWebhook').mockResolvedValue();
    const added = vi.spyOn(client, 'registerWebhook');
    await provider.ensureWebhook({ accountId: 'acc', linkId: 'link', url: 'https://new.test/api/webhooks/monzo/abc' });
    expect(listed).toHaveBeenCalledWith('access', 'acc');
    expect(removed.mock.calls).toEqual([['access', 'old']]);
    expect(added).not.toHaveBeenCalled();
  });
});
