import { describe, expect, it, vi } from 'vitest';
import { MonzoClient } from '#src/monzo/client.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import { tx } from '#test/support/monzo-fixtures.ts';

const json = (body: unknown) => Response.json(body);
const inJune2015 = () => Date.parse('2015-06-01T00:00:00Z');
const inJanuary2026 = () => Date.parse('2026-01-01T00:00:00Z');
const page = (start: number) =>
  Array.from({ length: 100 }, (_item, index) => tx({ id: `tx_${String(start + index)}` }));

describe('MonzoClient', () => {
  it('builds the sign-in URL and uses Monzo’s real URLs by default', async () => {
    const fetch = vi.fn(() => Promise.resolve(json({ accounts: [], transactions: [] })));
    const client = new MonzoClient({ clientId: 'cid', clientSecret: 'secret', fetch });
    const since = new Date(Date.now() + 2 * 86_400_000).toISOString();
    expect(await client.transactions({ accessToken: 'token', accountId: 'acc', since })).toEqual(
      [],
    );
    const url = new URL(
      client.authorizeUrl({ redirectUri: 'https://app.test/bank/callback', state: 'ref-1' }),
    );
    expect(url.origin).toBe('https://auth.monzo.com');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'cid',
      redirect_uri: 'https://app.test/bank/callback',
      response_type: 'code',
      state: 'ref-1',
    });
    await client.accounts('token');
    expect(fetch).toHaveBeenCalledWith(
      'https://api.monzo.com/accounts?',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(new MonzoClient({ clientId: 'c', clientSecret: 's' })).toBeInstanceOf(MonzoClient);
  });

  it('sends the client secret with token requests', async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(
        json({ access_token: 'a', refresh_token: 'r', expires_in: 60, user_id: 'u' }),
      ),
    );
    const client = new MonzoClient({
      clientId: 'cid',
      clientSecret: 'secret',
      apiUrl: 'http://monzo.test',
      fetch,
    });
    await client.refresh('r1');
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(Object.fromEntries(new URLSearchParams(init.body as string))).toEqual({
      client_id: 'cid',
      client_secret: 'secret',
      grant_type: 'refresh_token',
      refresh_token: 'r1',
    });
  });

  it('follows pages of 100 transactions', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ transactions: page(0) }))
      .mockResolvedValueOnce(json({ transactions: page(100) }))
      .mockResolvedValueOnce(json({ transactions: [] }));
    const client = new MonzoClient({
      clientId: 'c',
      clientSecret: 's',
      apiUrl: 'http://monzo.test/',
      fetch,
      now: inJune2015,
    });
    const all = await client.transactions({
      accessToken: 'token',
      accountId: 'acc',
      since: '2015-01-01T00:00:00Z',
    });
    expect(all).toHaveLength(200);
    const urls = fetch.mock.calls.map(([url]) => new URL(url as string));
    expect(urls.map((url) => url.searchParams.get('since'))).toEqual([
      '2015-01-01T00:00:00.000Z',
      'tx_99',
      'tx_199',
    ]);
    expect(urls.map((url) => url.searchParams.get('before'))).toEqual(
      Array.from({ length: 3 }, () => '2015-06-02T00:00:00.000Z'),
    );
    expect(urls[0]?.searchParams.get('expand[]')).toBe('merchant');
  });

  it('fetches long histories in windows of under a year, as Monzo requires', async () => {
    const fetch = vi.fn((_url: string | URL | Request) =>
      Promise.resolve(json({ transactions: [tx()] })),
    );
    const client = new MonzoClient({
      clientId: 'c',
      clientSecret: 's',
      apiUrl: 'http://monzo.test',
      fetch,
      now: inJanuary2026,
    });
    expect(
      await client.transactions({
        accessToken: 'token',
        accountId: 'acc',
        since: '2024-01-01T00:00:00Z',
      }),
    ).toHaveLength(3);
    const windows = fetch.mock.calls.map(([url]) => {
      const parameters = new URL(url).searchParams;
      return [parameters.get('since'), parameters.get('before')];
    });
    expect(windows).toEqual([
      ['2024-01-01T00:00:00.000Z', '2024-12-26T00:00:00.000Z'],
      ['2024-12-26T00:00:00.000Z', '2025-12-21T00:00:00.000Z'],
      ['2025-12-21T00:00:00.000Z', '2026-01-02T00:00:00.000Z'],
    ]);
    for (const [since, before] of windows) {
      expect(Date.parse(before as string) - Date.parse(since as string)).toBeLessThan(
        8760 * 3_600_000,
      );
    }
    expect(
      await client.transactions({
        accessToken: 'token',
        accountId: 'acc',
        since: '2026-01-02T00:00:00Z',
      }),
    ).toEqual([]);
  });

  it('explains errors', () => {
    expect(new MonzoError(403, '{"code":"forbidden.insufficient_permissions"}').code).toBe(
      'forbidden.insufficient_permissions',
    );
    expect(new MonzoError(500, 'oops').code).toBeUndefined();
    expect(new MonzoError(429, '{}').message).toMatch(/rate limit/);

    return Promise.resolve();
  });
});
