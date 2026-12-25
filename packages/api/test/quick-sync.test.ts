import { captureLog } from './captured-log.ts';
import { inTextOrder, valueIfKnown } from '@budget/core';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BankWatch, memoryStore, quietMinute } from '../src/bank-watch/index.ts';
import { MonzoClient } from '../src/monzo/client.ts';
import { MonzoError } from '../src/monzo/monzo-error.ts';
import { MonzoProvider } from '../src/monzo/provider.ts';
import { databaseOf, createTestApp, NOW } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;

let monzoApp: TestApp;
let monzo: string;
let logs: string[];

const MINUTE = 60_000;
let time = NOW.getTime();
const later = (ms: number) => {
  time += ms;
  monzoApp.setNow(new Date(time));
};

beforeEach(async () => {
  time = NOW.getTime();
  logs = captureLog();

  monzoApp = await createTestApp({ cronSecret: 'cron' });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await monzoApp.close();
});

async function link(): Promise<void> {
  const started = await monzoApp.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
  const url = new URL(started.body.link);
  const callback = new URL((await monzoApp.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
  const path = `/bank/links/${String(callback.searchParams.get('state'))}/complete`;
  const code = callback.searchParams.get('code');
  expect((await monzoApp.call('POST', path, { code })).status).toBe(409);
  monzo = (await monzoApp.call('POST', path, { code })).body.accountIds[0];
}

const post = (path: string, body: unknown = {}) =>
  monzoApp.monzoMock.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const quickSync = async () =>
  ((await (await monzoApp.cron('quick-sync')).response.json()) as { results: { imported: number; error?: string }[] }).results;
const sync = async () => (await monzoApp.call('POST', `/accounts/${monzo}/sync`)).body as { imported: number };

const pay = ({ name, amount, pending = false }: { name: string; amount: string; pending?: boolean }) =>
  post('/mock/pots/pot_mock_holiday/payments', { name, amount, pending });
const holiday = async () =>
  ((await monzoApp.call('GET', '/accounts')).body as { id: string; name: string }[]).find((first) => first.name === 'Holiday')!;
const ledger = async () =>
  ((await monzoApp.call('GET', `/transactions?accountId=${(await holiday()).id}`)).body.items as { payee: string }[]).map(
    (item) => item.payee,
  );

describe('the sync that runs every minute', () => {
  beforeEach(link);

  it('needs the cron secret', async () => {
    const { quiet, response } = await monzoApp.cron('quick-sync', 'wrong');
    expect([quiet, response.status]).toEqual([false, 403]);
    await quickSync();
    expect((await monzoApp.cron('quick-sync', 'wrong')).response.status).toBe(403);
  });

  it('syncs when it starts, then only once money has moved', async () => {
    expect(await quickSync()).toEqual([{ accountId: monzo, imported: 0 }]);
    later(MINUTE);
    expect(await quickSync()).toEqual([]);

    const database = databaseOf(monzoApp.repository);
    await database.execute(sql`update accounts set created_at = '2026-12-14T00:00:00Z' where pot_of is not null`);
    await pay({ name: 'Train Co', amount: '-20.00' });
    later(MINUTE);
    expect(await quickSync()).toEqual([{ accountId: monzo, imported: 1 }]);
    expect(await ledger()).toContain('Train Co');
    expect(logs.filter((line) => line.startsWith('[sync] Quick sync')).map((line) => /"why":"([^"]+)"/.exec(line)?.[1])).toEqual([
      'nothing to compare with',
      'money moved',
    ]);
    later(MINUTE);
    expect(await quickSync()).toEqual([]);
  });

  it('answers quiet minutes without starting the app, so the database stays asleep', async () => {
    expect((await monzoApp.cron('quick-sync')).quiet).toBe(false);
    later(MINUTE);
    expect((await monzoApp.cron('quick-sync')).quiet).toBe(true);
    expect((await monzoApp.cron('sync')).quiet).toBe(false);
    const running = await monzoApp.app.request('/api/cron/quick-sync', { headers: { authorization: 'Bearer cron' } });
    expect(await running.json()).toEqual({ results: [] });
  });

  it('syncs when Monzo’s access runs out, which renews it', async () => {
    await quickSync();
    const refresh = vi.spyOn(MonzoClient.prototype, 'refresh');
    const balance = vi.spyOn(MonzoClient.prototype, 'balance');
    for (let time = 0; time < 3; time++) balance.mockRejectedValueOnce(new MonzoError(401, '{}'));
    later(MINUTE);
    expect(await quickSync()).toEqual([{ accountId: monzo, imported: 0 }]);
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
    expect((await quickSync())[0]?.error).toBe('offline');
    later(9 * MINUTE);
    expect(await quickSync()).toEqual([]);
    later(MINUTE);
    expect((await quickSync())[0]?.error).toBeUndefined();
  });

  it('waits for the next minute when Monzo can’t be reached', async () => {
    await quickSync();
    vi.spyOn(MonzoClient.prototype, 'pots').mockRejectedValueOnce(new Error('offline'));
    later(MINUTE);
    expect(await quickSync()).toEqual([]);
    expect(logs).toContain('[sync] Couldn’t check the bank for changes {"error":"offline"}');
    await pay({ name: 'Train Co', amount: '-20.00' });
    later(MINUTE);
    expect(await quickSync()).toHaveLength(1);
  });

  it('stops asking for an hour once Monzo wants you to reconnect', async () => {
    await quickSync();
    const balance = vi.spyOn(MonzoClient.prototype, 'balance').mockRejectedValue(new MonzoError(401, '{}'));
    vi.spyOn(MonzoClient.prototype, 'refresh').mockRejectedValue(new MonzoError(401, '{}'));
    later(MINUTE);
    expect((await quickSync())[0]?.error).toMatch(/Reconnect Monzo/);
    const asked = balance.mock.calls.length;
    later(59 * MINUTE);
    expect(await quickSync()).toEqual([]);
    expect(balance).toHaveBeenCalledTimes(asked);
    later(MINUTE);
    expect(await quickSync()).toHaveLength(1);
  });

  it('syncs only the accounts it asked about', async () => {
    expect(await monzoApp.bank.syncAll({ only: [] })).toEqual([]);
    expect(await monzoApp.bank.syncAll({ only: [monzo] })).toHaveLength(1);
  });

  it('leaves it to one that’s already running', async () => {
    await monzoApp.repository.settings.claimLock({
      key: 'quickSyncLock',
      token: 'other',
      now: NOW.toISOString(),
      until: new Date(time + MINUTE).toISOString(),
    });
    expect(await quickSync()).toEqual([]);
  });
});

it('tries again in ten minutes when it can’t see what Monzo holds before a sync', async () => {
  await link();
  vi.spyOn(MonzoClient.prototype, 'balance').mockRejectedValueOnce(new Error('offline'));
  expect(await quickSync()).toHaveLength(1);
  expect(logs).toContain('[sync] Couldn’t check the bank for changes {"error":"offline"}');
  later(9 * MINUTE);
  expect(await quickSync()).toEqual([]);
  later(MINUTE);
  expect(await quickSync()).toHaveLength(1);
});

const request = (authorization?: string) =>
  new Request('http://localhost/api/cron/quick-sync', { headers: authorization ? { authorization } : {} });

describe('what the bank held at the last sync', () => {
  const client = new MonzoClient({ clientId: 'id', clientSecret: 'secret', apiUrl: undefined, authUrl: undefined });
  const accounts = [{ externalId: 'acc_1', accessToken: 'token-1' }];

  beforeEach(() => {
    vi.spyOn(client, 'balance').mockResolvedValue(1000 as never);
    vi.spyOn(client, 'pots').mockResolvedValue([]);
  });

  it('is shared by every copy of the app, and can only be read with its secret', async () => {
    const store = memoryStore();
    const first = new BankWatch({ store, secret: 'secret', client });
    await first.remember({ personId: 'owner', seen: await first.look(accounts), waitMs: MINUTE });
    expect(await new BankWatch({ store, secret: 'secret', client }).due()).toBeNull();
    expect((await new BankWatch({ store, secret: 'another', client }).due())?.('owner')).toBe('nothing to compare with');
    expect(await store.get()).not.toContain('token-1');
  });

  it('is asked for again by the app when Monzo refuses, but not when it fails', async () => {
    const watch = new BankWatch({ store: memoryStore(), secret: 'secret', client });
    await watch.remember({ personId: 'owner', seen: await watch.look(accounts), waitMs: MINUTE });
    for (const [status, why] of [
      [401, 'access ran out'],
      [403, 'access ran out'],
      [500, null],
    ] as const) {
      vi.spyOn(client, 'balance').mockRejectedValueOnce(new MonzoError(status, '{}'));
      expect((await watch.due())?.('owner') ?? null).toBe(why);
    }
  });

  it('is only used for the minute’s request, with the cron secret', async () => {
    const watch = new BankWatch({ store: memoryStore(), secret: 'secret', client });
    await watch.remember({ personId: 'owner', seen: await watch.look(accounts), waitMs: MINUTE });
    expect(await (await quietMinute({ request: request('Bearer cron'), cronSecret: 'cron', watch }))?.json()).toEqual({ results: [] });
    expect(await quietMinute({ request: request(), cronSecret: 'cron', watch })).toBeNull();
    expect(await quietMinute({ request: request('Bearer cron'), cronSecret: undefined, watch })).toBeNull();
    expect(await quietMinute({ request: request('Bearer cron'), cronSecret: 'cron', watch: null })).toBeNull();
  });
});

it('has nothing to do every minute without a linked account, or without Monzo', async () => {
  expect(await quickSync()).toEqual([]);
  await monzoApp.close();
  monzoApp = await createTestApp({ monzo: false, cronSecret: 'cron' });
  expect(await quickSync()).toEqual([]);
});

async function asked(work: () => unknown): Promise<Record<string, string>> {
  const transactions = vi.spyOn(MonzoClient.prototype, 'transactions');
  await work();
  const since = Object.fromEntries(transactions.mock.calls.map(([{ accountId, since: from }]) => [accountId, from.slice(0, 10)]));
  expect(Object.keys(since)).toHaveLength(transactions.mock.calls.length);
  transactions.mockRestore();
  return since;
}

describe('how far back a sync looks', () => {
  beforeEach(link);

  it('is a few days for a sync, and five weeks for the daily one', async () => {
    const quick = await asked(sync);
    const daily = await asked(() => monzoApp.cron('sync'));
    const main = Object.keys(quick).find((id) => !id.startsWith('acc_pot_')) as string;
    expect(valueIfKnown(quick, main)).toBe('2026-12-09');
    expect(valueIfKnown(daily, main)).toBe('2026-11-09');
  });

  it('goes back to the oldest payment still pending', async () => {
    const { id } = await holiday();
    const waiting = (accountId: string, date: string) =>
      monzoApp.repository.pending.replacePending(accountId, [
        { importId: `old-${date}`, date, amount: -500, payee: 'Hotel', memo: '', categoryId: null },
      ]);
    const database = databaseOf(monzoApp.repository);
    await database.execute(sql`update accounts set created_at = '2026-11-01T00:00:00Z' where pot_of is not null`);
    await waiting(monzo, '2026-12-05');
    await waiting(id, '2026-12-03');
    const since = await asked(sync);
    expect(since[Object.keys(since).find((account) => !account.startsWith('acc_pot_')) as string]).toBe('2026-12-04');
    expect(
      Object.entries(since)
        .filter(([account]) => account.startsWith('acc_pot_'))
        .map(([, from]) => from),
    ).toContain('2026-12-02');
  });
});

const bill = (importId: string, date: string) => ({
  importId,
  date,
  amount: -900,
  payee: importId,
  memo: '',
  potId: 'pot_mock_holiday',
});

describe('a bill paid from a pot, on a quick sync', () => {
  beforeEach(link);

  it('isn’t given a move of its own when the bank’s may be from before the days it asked for', async () => {
    const read = MonzoProvider.prototype.read;
    vi.spyOn(MonzoProvider.prototype, 'read').mockImplementation(async function (this: MonzoProvider, ...arguments_) {
      const reading = await read.apply(this, arguments_);
      return { ...reading, transactions: [...reading.transactions, bill('early', '2026-12-10'), bill('late', '2026-12-13')] };
    });
    await sync();
    const imports = await monzoApp.repository.imports.knownImports(monzo, ['early', 'early:from-pot', 'late', 'late:from-pot']);
    expect([...imports].toSorted(inTextOrder)).toEqual(['early', 'late', 'late:from-pot']);
  });
});
