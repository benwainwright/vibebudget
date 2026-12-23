import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MonzoClient, MonzoError } from '../src/monzo/client.ts';
import { MonzoProvider } from '../src/monzo/provider.ts';
import { createTestApp, NOW } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;

let m: TestApp;
let monzo: string;
let logs: string[];

const MINUTE = 60_000;
let time = NOW.getTime();
const later = (ms: number) => {
  time += ms;
  m.setNow(new Date(time));
};

beforeEach(async () => {
  time = NOW.getTime();
  logs = [];
  vi.spyOn(console, 'info').mockImplementation((line: string) => void logs.push(line));
  m = await createTestApp({ providers: ['monzo'], cronSecret: 'cron' });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await m.close();
});

/** Links the mock Monzo account, approving access on the second try as the app asks. */
async function link(): Promise<void> {
  const started = await m.call('POST', '/bank/links', { institutionId: 'monzo', redirectOrigin: 'http://localhost:5173' });
  const url = new URL(started.body.link);
  const callback = new URL((await m.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
  const path = `/bank/links/${callback.searchParams.get('state')}/complete`;
  const code = callback.searchParams.get('code');
  expect((await m.call('POST', path, { code })).status).toBe(409);
  monzo = (await m.call('POST', path, { code })).body.accountIds[0];
}

const post = (path: string, body: unknown = {}) =>
  m.monzoMock.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const cron = (path: string, secret = 'cron') => m.app.request(`/api/cron/${path}`, { headers: { authorization: `Bearer ${secret}` } });
/** What a minute's quick sync synced: nothing when there was nothing to do. */
const quickSync = async () => ((await (await cron('quick-sync')).json()) as { results: { imported: number; error?: string }[] }).results;
const sync = async () => (await m.call('POST', `/accounts/${monzo}/sync`)).body as { imported: number };

const pay = (name: string, amount: string, pending = false) => post('/mock/pots/pot_mock_holiday/payments', { name, amount, pending });
const holiday = async () => ((await m.call('GET', '/accounts')).body as { id: string; name: string }[]).find((a) => a.name === 'Holiday')!;
const ledger = async () =>
  ((await m.call('GET', `/transactions?accountId=${(await holiday()).id}`)).body.items as { payee: string }[]).map((item) => item.payee);

/** Counts what the database is asked while `work` runs. */
async function queries(work: () => Promise<unknown>): Promise<number> {
  const { db } = m.repository as unknown as { db: { $client: { query: (...args: unknown[]) => unknown } } };
  const asked = vi.spyOn(db.$client, 'query');
  await work();
  const count = asked.mock.calls.length;
  asked.mockRestore();
  return count;
}

describe('the sync that runs every minute', () => {
  beforeEach(link);

  it('needs the cron secret', async () => {
    expect((await cron('quick-sync', 'wrong')).status).toBe(403);
  });

  it('syncs when it starts, then only once money has moved', async () => {
    expect(await quickSync()).toEqual([{ accountId: monzo, imported: 0 }]);
    later(MINUTE);
    expect(await quickSync()).toEqual([]);

    // The mock dates payments by its own clock; the pot has been in the app since before then.
    const { db } = m.repository as unknown as { db: { execute: (query: unknown) => Promise<unknown> } };
    await db.execute(sql`update accounts set created_at = '2026-12-14T00:00:00Z' where pot_of is not null`);
    await pay('Train Co', '-20.00');
    later(MINUTE);
    expect(await quickSync()).toEqual([{ accountId: monzo, imported: 1 }]);
    expect(await ledger()).toContain('Train Co');
    expect(logs.filter((line) => line.startsWith('[sync] Quick sync')).map((line) => /"why":"([^"]+)"/.exec(line)?.[1])).toEqual([
      'just started',
      'money moved',
    ]);
    later(MINUTE);
    expect(await quickSync()).toEqual([]);
  });

  it('leaves the database asleep while nothing happens', async () => {
    expect(await queries(quickSync)).toBeGreaterThan(0);
    later(MINUTE);
    expect(await queries(quickSync)).toBe(0);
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
    await pay('Train Co', '-20.00');
    later(MINUTE);
    expect(await quickSync()).toHaveLength(1);
  });

  it('stops asking once Monzo wants you to reconnect, until it’s been an hour', async () => {
    await quickSync();
    const balance = vi.spyOn(MonzoClient.prototype, 'balance').mockRejectedValue(new MonzoError(401, '{}'));
    vi.spyOn(MonzoClient.prototype, 'refresh').mockRejectedValue(new MonzoError(401, '{}'));
    later(MINUTE);
    expect(await quickSync()).toEqual([]);
    const asked = balance.mock.calls.length;
    later(MINUTE);
    expect(await quickSync()).toEqual([]);
    expect(balance).toHaveBeenCalledTimes(asked);

    // Then it syncs, so the app says so, and leaves it another hour.
    later(58 * MINUTE);
    expect((await quickSync())[0]?.error).toMatch(/Reconnect Monzo/);
    later(10 * MINUTE);
    expect(await quickSync()).toEqual([]);
  });

  it('syncs only the accounts it asked about', async () => {
    expect(await m.bank.syncAll({ only: [] })).toEqual([]);
    expect(await m.bank.syncAll({ only: [monzo] })).toHaveLength(1);
  });

  it('leaves it to one that’s already running', async () => {
    await m.repository.claimLock('quickSyncLock', 'other', NOW.toISOString(), new Date(time + MINUTE).toISOString());
    expect(await quickSync()).toEqual([]);
  });
});

it('has nothing to do every minute without a linked bank, or an account with pots', async () => {
  expect(await quickSync()).toEqual([]);
  await m.close();
  m = await createTestApp({ providers: [], cronSecret: 'cron' });
  expect(await quickSync()).toEqual([]);
});

describe('how far back a sync looks', () => {
  beforeEach(link);

  /** The days each account's transactions were asked for from, by the bank's name for it. */
  async function asked(work: () => unknown): Promise<Record<string, string>> {
    const transactions = vi.spyOn(MonzoClient.prototype, 'transactions');
    await work();
    const since = Object.fromEntries(transactions.mock.calls.map(([, account, from]) => [account, from.slice(0, 10)]));
    expect(Object.keys(since)).toHaveLength(transactions.mock.calls.length);
    transactions.mockRestore();
    return since;
  }

  it('is a few days for a sync, and five weeks for the daily one', async () => {
    const quick = await asked(sync);
    const daily = await asked(() => cron('sync'));
    const main = Object.keys(quick).find((id) => !id.startsWith('acc_pot_')) as string;
    expect(quick[main]).toBe('2026-12-09');
    expect(daily[main]).toBe('2026-11-09');
  });

  it('goes back to the oldest payment still pending', async () => {
    const { id } = await holiday();
    const waiting = (accountId: string, date: string) =>
      m.repository.replacePending(accountId, [{ importId: `old-${date}`, date, amount: -500, payee: 'Hotel', memo: '', categoryId: null }]);
    const { db } = m.repository as unknown as { db: { execute: (query: unknown) => Promise<unknown> } };
    await db.execute(sql`update accounts set created_at = '2026-11-01T00:00:00Z' where pot_of is not null`);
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

describe('a bill paid from a pot, on a quick sync', () => {
  beforeEach(link);

  it('isn’t given a move of its own when the bank’s may be from before the days it asked for', async () => {
    const read = MonzoProvider.prototype.read;
    const bill = (importId: string, date: string) => ({
      importId,
      date,
      amount: -900,
      payee: importId,
      memo: '',
      potId: 'pot_mock_holiday',
    });
    vi.spyOn(MonzoProvider.prototype, 'read').mockImplementation(async function (this: MonzoProvider, ...args) {
      const reading = await read.apply(this, args);
      return { ...reading, transactions: [...reading.transactions, bill('early', '2026-12-10'), bill('late', '2026-12-13')] };
    });
    await sync();
    const imports = await m.repository.knownImports(monzo, ['early', 'early:from-pot', 'late', 'late:from-pot']);
    expect([...imports].sort()).toEqual(['early', 'late', 'late:from-pot']);
  });
});
