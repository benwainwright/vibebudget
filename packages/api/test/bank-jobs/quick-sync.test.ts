import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { MonzoClient } from '#src/monzo/client.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import { MonzoProvider } from '#src/monzo/provider.ts';
import { NOW } from '#test/support/now.ts';
import { holiday, link, MINUTE, monzoApp, seeded } from '#test/support/quick-sync-fixtures.ts';
import { databaseOf } from '#test/support/repository.ts';
import { createTestApp } from '#test/support/test-app.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const later = (ms: number) => {
  seeded.time += ms;
  monzoApp.setNow(new Date(seeded.time));
};

const post = (path: string, body: unknown = {}) =>
  monzoApp.monzoMock.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const quickSync = async () => {
  const { response } = await monzoApp.cron('quick-sync');
  expect(response.headers.get('etag')).toBeNull();
  expect(response.headers.get('cache-control')).toBe('no-store');
  return ((await response.json()) as { results: { imported: number; error?: string }[] }).results;
};

const payForTrain = () => post('/mock/pots/pot_mock_holiday/payments', { name: 'Train Co', amount: '-20.00', pending: false });

const ledger = async () => {
  const { id } = await holiday();
  const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${id}`);
  return (items as { payee: string }[]).map((item) => item.payee);
};

describe('the sync that runs every minute', () => {
  beforeEach(link);

  it('needs the cron secret', async () => {
    const { quiet, response } = await monzoApp.cron('quick-sync', 'wrong');
    expect([quiet, response.status]).toEqual([false, 403]);
    await quickSync();
    expect(await monzoApp.cron('quick-sync', 'wrong')).toHaveProperty('response.status', 403);
  });

  it('syncs when it starts, then only once money has moved', async () => {
    expect(await quickSync()).toEqual<unknown>([{ accountId: seeded.monzo, imported: 0 }]);
    later(MINUTE);
    expect(await quickSync()).toEqual([]);

    const database = databaseOf(monzoApp.repository);
    await database.execute(sql`update accounts set created_at = '2026-12-14T00:00:00Z' where pot_of is not null`);
    await payForTrain();
    later(MINUTE);
    expect(await quickSync()).toEqual<unknown>([{ accountId: seeded.monzo, imported: 1 }]);
    expect(await ledger()).toContain('Train Co');
    expect(seeded.logs.filter((line) => line.startsWith('[sync] Quick sync')).map((line) => /"why":"([^"]+)"/.exec(line)?.[1])).toEqual([
      'nothing to compare with',
      'money moved',
    ]);
    later(MINUTE);
    expect(await quickSync()).toEqual([]);
  });

  it('answers quiet minutes without starting the app, so the database stays asleep', async () => {
    expect(await monzoApp.cron('quick-sync')).toHaveProperty('quiet', false);
    later(MINUTE);
    expect(await monzoApp.cron('quick-sync')).toHaveProperty('quiet', true);
    expect(await monzoApp.cron('sync')).toHaveProperty('quiet', false);
    const running = await monzoApp.app.request('/api/cron/quick-sync', { headers: { authorization: 'Bearer cron' } });
    expect(await running.json()).toEqual({ results: [] });
  });

  it('syncs when Monzo’s access runs out, which renews it', async () => {
    await quickSync();
    const refresh = vi.spyOn(MonzoClient.prototype, 'refresh');
    const balance = vi.spyOn(MonzoClient.prototype, 'getBalance');
    for (let time = 0; time < 3; time++) {
      balance.mockRejectedValueOnce(new MonzoError(401, '{}'));
    }
    later(MINUTE);
    expect(await quickSync()).toEqual<unknown>([{ accountId: seeded.monzo, imported: 0 }]);
    expect(refresh).toHaveBeenCalledOnce();
    later(MINUTE);
    expect(await quickSync()).toEqual([]);
  });

  it('syncs after an hour of quiet, for payments that have settled', async () => {
    await quickSync();
    later(59 * MINUTE);
    expect(await quickSync()).toEqual([]);
    later(MINUTE);
    expect(await quickSync()).toHaveLength(1);
  });

  it('tries again ten minutes after a sync that failed', async () => {
    vi.spyOn(MonzoProvider.prototype, 'read').mockRejectedValueOnce(new Error('offline'));
    const [first] = await quickSync();
    expect(first?.error).toBe('offline');
    later(9 * MINUTE);
    expect(await quickSync()).toEqual([]);
    later(MINUTE);
    const [updatedFirst] = await quickSync();
    expect(updatedFirst?.error).toBeUndefined();
  });

  it('waits for the next minute when Monzo can’t be reached', async () => {
    await quickSync();
    vi.spyOn(MonzoClient.prototype, 'listPots').mockRejectedValueOnce(new Error('offline'));
    later(MINUTE);
    expect(await quickSync()).toEqual([]);
    expect(seeded.logs).toContain('[sync] Couldn’t check the bank for changes {"error":"offline"}');
    await payForTrain();
    later(MINUTE);
    expect(await quickSync()).toHaveLength(1);
  });

  it('stops asking for an hour once Monzo wants you to reconnect', async () => {
    await quickSync();
    const balance = vi.spyOn(MonzoClient.prototype, 'getBalance').mockRejectedValue(new MonzoError(401, '{}'));
    vi.spyOn(MonzoClient.prototype, 'refresh').mockRejectedValue(new MonzoError(401, '{}'));
    later(MINUTE);
    const [first] = await quickSync();
    expect(first?.error).toMatch(/Reconnect Monzo/);
    const asked = balance.mock.calls.length;
    later(59 * MINUTE);
    expect(await quickSync()).toEqual([]);
    expect(balance).toHaveBeenCalledTimes(asked);
    later(MINUTE);
    expect(await quickSync()).toHaveLength(1);
  });

  it('syncs only the accounts it asked about', async () => {
    expect(await monzoApp.bank.syncAll({ only: [] })).toEqual([]);
    expect(await monzoApp.bank.syncAll({ only: [seeded.monzo] })).toHaveLength(1);
  });

  it('leaves it to one that’s already running', async () => {
    await monzoApp.repository.settings.claimLock({
      key: 'quickSyncLock',
      token: 'other',
      now: NOW.toISOString(),
      until: new Date(seeded.time + MINUTE).toISOString(),
    });
    expect(await quickSync()).toEqual([]);
  });
});

describe('a quick sync before it knows what Monzo holds', () => {
  it('tries again in ten minutes when it can’t see what Monzo holds before a sync', async () => {
    await link();
    vi.spyOn(MonzoClient.prototype, 'getBalance').mockRejectedValueOnce(new Error('offline'));
    expect(await quickSync()).toHaveLength(1);
    expect(seeded.logs).toContain('[sync] Couldn’t check the bank for changes {"error":"offline"}');
    later(9 * MINUTE);
    expect(await quickSync()).toEqual([]);
    later(MINUTE);
    expect(await quickSync()).toHaveLength(1);
  });
});

describe('a quick sync with nothing linked', () => {
  it('has nothing to do every minute without a linked account, or without Monzo', async () => {
    expect(await quickSync()).toEqual([]);
    Object.assign(monzoApp, await createTestApp({ monzo: false, cronSecret: 'cron' }));
    expect(await quickSync()).toEqual([]);
  });
});
