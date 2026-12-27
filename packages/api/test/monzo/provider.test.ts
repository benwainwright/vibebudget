import { describe, expect, it, vi } from 'vitest';
import { ApprovalPendingError, ReconnectRequiredError } from '#src/errors.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import { MonzoProvider } from '#src/monzo/provider.ts';
import { mockMonzo } from '#test/support/mock-monzo.ts';
import { memoryStore, now, tokens, tx } from '#test/support/monzo-fixtures.ts';
import { NOW } from '#test/support/now.ts';

describe('MonzoProvider', () => {
  it('refreshes a rejected access token once', async () => {
    const { client } = mockMonzo();
    const store = memoryStore({ link: tokens({ accessToken: 'stale' }) });
    const provider = new MonzoProvider({ client, tokens: store, now });
    vi.spyOn(client, 'refresh').mockResolvedValueOnce({
      access_token: 'fresh',
      refresh_token: 'r2',
      expires_in: 60,
      user_id: 'u',
    });
    const accounts = vi
      .spyOn(client, 'accounts')
      .mockRejectedValueOnce(new MonzoError(401, '{}'))
      .mockResolvedValueOnce([
        { id: 'acc_1', description: 'user_1', created: '2020-01-01T00:00:00Z' },
      ]);
    await expect(
      provider.completeLink({ reference: 'link', externalId: 'x', code: undefined }),
    ).resolves.toEqual({
      externalId: 'user_1',
      accounts: [{ externalId: 'acc_1', name: 'Monzo Current Account', currency: 'GBP' }],
    });
    expect(accounts).toHaveBeenLastCalledWith('fresh');
    expect(store.data.get('link')?.refreshToken).toBe('r2');
  });

  it('asks you to reconnect when tokens are missing or can no longer be refreshed', async () => {
    const { client } = mockMonzo();
    const store = memoryStore({ old: tokens({ expiresAt: 0 }) });
    const provider = new MonzoProvider({ client, tokens: store, now });
    await expect(
      provider.read({ accountId: 'acc', dateFrom: undefined, linkId: 'missing' }),
    ).rejects.toBeInstanceOf(ReconnectRequiredError);
    vi.spyOn(client, 'refresh').mockRejectedValueOnce(new MonzoError(401, '{}'));
    await expect(
      provider.read({ accountId: 'acc', dateFrom: undefined, linkId: 'old' }),
    ).rejects.toThrow(/access has ended/);
    vi.spyOn(client, 'refresh').mockRejectedValueOnce(new MonzoError(500, 'down'));
    await expect(
      provider.read({ accountId: 'acc', dateFrom: undefined, linkId: 'old' }),
    ).rejects.toBeInstanceOf(MonzoError);
  });

  it('passes other errors through', async () => {
    const { client } = mockMonzo();
    const provider = new MonzoProvider({ client, tokens: memoryStore({ link: tokens() }), now });
    vi.spyOn(client, 'accounts').mockRejectedValueOnce(new MonzoError(500, 'down'));
    await expect(
      provider.completeLink({ reference: 'link', externalId: 'x', code: undefined }),
    ).rejects.toBeInstanceOf(MonzoError);
    vi.spyOn(client, 'transactions').mockRejectedValueOnce(new MonzoError(500, 'down'));
    await expect(
      provider.read({ accountId: 'acc', dateFrom: '2026-12-01', linkId: 'link' }),
    ).rejects.toBeInstanceOf(MonzoError);
    vi.spyOn(client, 'accounts').mockRejectedValueOnce(new MonzoError(403, '{}'));
    await expect(
      provider.completeLink({ reference: 'link', externalId: 'x', code: undefined }),
    ).rejects.toBeInstanceOf(ApprovalPendingError);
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
      tx({
        created: NOW.toISOString(),
        scheme: 'uk_retail_pot',
        metadata: { pot_id: 'pot_1' },
        settled: undefined,
        amount: 50,
      }),
      tx({ amount: -200 }),
    ]);
    expect(
      await provider.read({ accountId: 'acc', dateFrom: '2026-12-07', linkId: 'link' }),
    ).toHaveProperty('balance', 10_814);
    expect(transactions.mock.calls).toEqual([
      [{ accessToken: 'access', accountId: 'acc', since: '2026-12-07T00:00:00Z' }],
    ]);
  });

  it('books payments that never settled once they’ve been pending longer than the pending list looks back', async () => {
    const { client } = mockMonzo();
    const provider = new MonzoProvider({ client, tokens: memoryStore({ link: tokens() }), now });
    vi.spyOn(client, 'balance').mockResolvedValueOnce({ balance: 0, currency: 'GBP' });
    vi.spyOn(client, 'transactions').mockResolvedValueOnce([
      tx({ id: 'stuck', settled: '', created: '2026-11-20T09:00:00.000Z', amount: -997 }),
      tx({ id: 'recent', settled: '', created: '2026-12-10T09:00:00.000Z', amount: -500 }),
      tx({
        id: 'declined',
        settled: '',
        created: '2026-11-20T09:00:00.000Z',
        decline_reason: 'INSUFFICIENT_FUNDS',
      }),
      tx({ id: 'check', settled: '', created: '2026-11-20T09:00:00.000Z', amount: 0 }),
      tx({
        id: 'pot',
        settled: '',
        created: '2026-11-20T09:00:00.000Z',
        scheme: 'uk_retail_pot',
        metadata: { pot_id: 'pot_1' },
      }),
      tx({ id: 'done' }),
    ]);
    const read = await provider.read({ accountId: 'acc', dateFrom: '2026-11-01', linkId: 'link' });
    expect(read.transactions.map((item) => item.importId)).toEqual(['stuck', 'done']);
    expect(read.pending.map((item) => item.importId)).toEqual(['recent']);
  });

  it('lists pending card payments, but not card checks, pot moves or settled ones', async () => {
    const { client } = mockMonzo();
    const provider = new MonzoProvider({ client, tokens: memoryStore({ link: tokens() }), now });
    vi.spyOn(client, 'balance').mockResolvedValueOnce({ balance: 0, currency: 'GBP' });
    vi.spyOn(client, 'transactions').mockResolvedValueOnce([
      tx({ id: 'waiting', settled: '', amount: -500 }),
      tx({ id: 'check', settled: '', amount: 0 }),
      tx({
        id: 'pot',
        settled: '',
        amount: -100,
        scheme: 'uk_retail_pot',
        metadata: { pot_id: 'pot_1' },
      }),
      tx({ id: 'done', amount: -200 }),
    ]);
    const { pending } = await provider.read({
      accountId: 'acc',
      dateFrom: '2026-12-01',
      linkId: 'link',
    });
    expect(pending.map((item) => item.importId)).toEqual(['waiting']);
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
      .mockResolvedValue({
        access_token: 'fresh',
        refresh_token: 'r2',
        expires_in: 3600,
        user_id: 'u',
      });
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
    store.data.set('link', tokens({ accessToken: 'theirs', refreshToken: 'r2' }));
    const refresh = vi.spyOn(client, 'refresh');
    pots.mockRejectedValueOnce(new MonzoError(401, '{}'));
    await provider.pots('acc', 'link');
    expect(pots).toHaveBeenLastCalledWith('theirs', 'acc');
    expect(refresh).not.toHaveBeenCalled();
  });
});
