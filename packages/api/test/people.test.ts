import { log } from '../src/log.ts';
import { captureLog } from './captured-log.ts';
import { sql } from 'drizzle-orm';
import { sign } from 'hono/jwt';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webhookSecret } from '../src/auth.ts';
import { People } from '../src/people.ts';
import { Seal } from '../src/seal.ts';
import { createTestApp, NOW } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
type Call = Awaited<ReturnType<TestApp['signIn']>>;

const PASSWORD = 'correct horse';
const MINUTE = 60_000;
let testApp: TestApp;
let logs: string[];

beforeEach(async () => {
  logs = captureLog();

  testApp = await createTestApp({ cronSecret: 'cron', buildId: 'build' });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

async function add(name: string): Promise<{ id: string; call: Call }> {
  const { status, body } = await testApp.call('POST', '/users', { name, password: PASSWORD });
  expect(status).toBe(201);
  return { id: body.id, call: await testApp.signIn(PASSWORD, name) };
}

describe('the first person', () => {
  it('is the admin, and signs in with the app’s password, by name or without one', async () => {
    for (const name of [undefined, 'admin', 'ADMIN']) {
      const call = await testApp.signIn('secret', name);
      expect((await call('GET', '/me')).body).toEqual({
        id: 'owner',
        name: 'admin',
        isAdmin: true,
        createdAt: expect.any(String),
        ownMonzoClient: null,
      });
    }
  });

  it('stays signed in from before there were other people', async () => {
    const before = await sign({ sub: 'owner', iat: 1, exp: Math.floor(Date.now() / 1000) + 1000 }, 'auth-secret', 'HS256');
    expect((await testApp.send('GET', '/me', undefined, before)).body.isAdmin).toBe(true);
  });

  it('keeps using access tokens and the webhook address from before', async () => {
    const { token } = (await testApp.call('POST', '/access-tokens', { name: 'Old' })).body as { token: string };
    const { createHash } = await import('node:crypto');
    const old = token.replace('.owner', '');
    const hash = createHash('sha256').update(old).digest('hex');
    await testApp.database.db.execute(sql`update access_tokens set hash = ${hash}`);
    expect((await testApp.send('GET', '/accounts', undefined, old)).status).toBe(200);
    expect(webhookSecret('auth-secret', 'owner')).toBe(webhookSecret('auth-secret'));
  });

  it('can choose another name and password, which ends every other session', async () => {
    const elsewhere = await testApp.signIn('secret');
    expect((await testApp.call('PATCH', '/me', { name: 'Ben' })).body.name).toBe('Ben');
    expect((await testApp.call('POST', '/me/password', { current: 'wrong', password: PASSWORD })).body).toEqual({
      error: 'Your current password isn’t right',
    });
    expect((await testApp.call('POST', '/me/password', { current: 'secret', password: 'short' })).status).toBe(400);
    const { token } = (await testApp.call('POST', '/me/password', { current: 'secret', password: PASSWORD })).body;
    expect((await testApp.send('GET', '/me', undefined, token)).body.name).toBe('Ben');
    expect((await elsewhere('GET', '/me')).status).toBe(401);
    expect((await testApp.send('POST', '/auth/login', { password: 'secret' })).status).toBe(401);
    expect((await testApp.send('POST', '/auth/login', { name: 'ben', password: PASSWORD })).status).toBe(200);
    await testApp.people.ensureOwner('admin');
    expect((await testApp.people.find('owner'))?.name).toBe('Ben');
  });
});

const names = async (call: Call) => (await call('GET', '/accounts')).body.map((account: { name: string }) => account.name);

describe('adding people', () => {
  it('lets them sign in, to a budget of their own', async () => {
    const sam = await add('Sam');
    expect((await sam.call('GET', '/me')).body).toMatchObject({ name: 'Sam', isAdmin: false, ownMonzoClient: false });
    expect((await testApp.call('GET', '/users')).body.map((user: { name: string }) => user.name)).toEqual(['admin', 'Sam']);

    await testApp.call('POST', '/accounts', { name: 'Ben’s cash', type: 'cash', startingBalance: 5000 });
    const group = (await testApp.call('POST', '/groups', { name: 'Ben’s bills' })).body;
    const category = (await testApp.call('POST', '/categories', { groupId: group.id, name: 'Rent' })).body;
    await sam.call('POST', '/accounts', { name: 'Sam’s cash', type: 'cash', startingBalance: 700 });
    expect(await names(testApp.call)).toEqual(['Ben’s cash']);
    expect(await names(sam.call)).toEqual(['Sam’s cash']);
    expect((await sam.call('GET', '/categories')).body).toEqual({ groups: [], categories: [] });
    expect((await sam.call('PATCH', `/categories/${String(category.id)}`, { name: 'Mine' })).status).toBe(404);
    expect((await sam.call('GET', '/budget/2026-12')).body.readyToAssign).toBe(700);
    expect((await testApp.call('GET', '/budget/2026-12')).body.readyToAssign).toBe(5000);
  });

  it('keeps a change made in several steps to whoever made it', async () => {
    const sam = await add('Sam');
    await testApp.call('POST', '/accounts', { name: 'Ben’s cash', type: 'cash', startingBalance: 5000 });
    const { body: file } = await testApp.call('GET', '/export');
    expect((await sam.call('POST', '/import', file)).status).toBe(200);
    const mine = (await sam.call('GET', '/accounts')).body[0];
    expect(mine.name).toBe('Ben’s cash');
    await sam.call('POST', '/import', { ...file, tables: {} });
    expect((await sam.call('GET', '/accounts')).body).toEqual([]);
    expect((await testApp.call('GET', '/accounts')).body).toHaveLength(1);
    const broken = { ...file, tables: { ...file.tables, assignments: [{ month: '2026-12', categoryId: 'none', amount: 1 }] } };
    expect((await sam.call('POST', '/import', broken)).status).toBe(400);
    expect((await sam.call('GET', '/accounts')).body).toEqual([]);
  });

  it('never answers one person with what the browser kept for another', async () => {
    const sam = await add('Sam');
    const get = (call: Call, etag = '') =>
      testApp.app.request('/api/accounts', { headers: { authorization: `Bearer ${call.token}`, 'if-none-match': etag } });
    const etag = (await get(sam.call)).headers.get('etag') as string;
    expect((await get(sam.call, etag)).status).toBe(304);
    const ours = await get(testApp.call, etag.replace(/\.\d+\./, `.${String(await testApp.repository.copies.dataVersion())}.`));
    expect(ours.status).toBe(200);
    expect(ours.headers.get('vary')).toBe('authorization');
  });

  it('is only for the admin, in the app', async () => {
    const sam = await add('Sam');
    for (const [method, path, body] of [
      ['GET', '/users'],
      ['POST', '/users', { name: 'Eve', password: PASSWORD }],
      ['POST', '/users/owner/password', { password: PASSWORD }],
      ['DELETE', '/users/owner'],
    ] as const) {
      expect(await sam.call(method, path, body)).toEqual({ status: 403, body: { error: 'Only the admin can do this' } });
    }
    const { token } = (await testApp.call('POST', '/access-tokens', { name: 'Script', canChange: true })).body;
    for (const path of ['/users', '/me']) expect((await testApp.send('GET', path, undefined, token)).status).toBe(403);
    expect((await testApp.app.request('/api/users')).status).toBe(401);
  });

  it('refuses a name that’s taken, and a short password', async () => {
    const sam = await add('Sam');
    expect((await testApp.call('POST', '/users', { name: 'sam', password: PASSWORD })).body.error).toBe('Someone is already called sam');
    expect((await testApp.call('POST', '/users', { name: 'Eve', password: 'short' })).status).toBe(400);
    expect((await sam.call('PATCH', '/me', { name: 'Admin' })).status).toBe(400);
    expect((await sam.call('PATCH', '/me', { name: 'SAM' })).body.name).toBe('SAM');
  });

  it('gives a new password to someone who forgot theirs, signing them out', async () => {
    const sam = await add('Sam');
    expect((await testApp.call('POST', `/users/${sam.id}/password`, { password: 'another password' })).status).toBe(200);
    expect((await sam.call('GET', '/me')).status).toBe(401);
    expect((await testApp.send('POST', '/auth/login', { name: 'Sam', password: PASSWORD })).status).toBe(401);
    expect((await (await testApp.signIn('another password', 'Sam'))('GET', '/me')).status).toBe(200);
    expect((await testApp.call('POST', '/users/nobody/password', { password: PASSWORD })).status).toBe(404);
    expect((await testApp.call('POST', '/users/owner/password', { password: PASSWORD })).status).toBe(400);
  });

  it('removes someone and their budget for good, but not the admin', async () => {
    const sam = await add('Sam');
    const { token } = (await sam.call('POST', '/access-tokens', { name: 'Script' })).body;
    expect((await testApp.send('GET', '/accounts', undefined, token)).status).toBe(200);
    const schemas = async () =>
      ((await testApp.database.db.execute(sql`select nspname from pg_namespace`)) as unknown as { rows: { nspname: string }[] }).rows.map(
        (row) => row.nspname,
      );
    const theirs = `budget_${sam.id.replaceAll('-', '')}`;
    expect(await schemas()).toContain(theirs);
    expect((await testApp.call('DELETE', `/users/${sam.id}`)).status).toBe(200);
    expect(await schemas()).not.toContain(theirs);
    expect((await sam.call('GET', '/accounts')).status).toBe(401);
    expect((await testApp.send('GET', '/accounts', undefined, token)).status).toBe(401);
    expect((await testApp.send('POST', '/auth/login', { name: 'Sam', password: PASSWORD })).status).toBe(401);
    expect((await testApp.call('DELETE', `/users/${sam.id}`)).status).toBe(404);
    expect((await testApp.call('DELETE', '/users/owner')).body.error).toBe('The admin can’t be removed');
  });

  it('tries again to open a budget that couldn’t be', async () => {
    const sam = await add('Sam');
    const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    vi.spyOn(testApp.database, 'openBudget').mockRejectedValueOnce(new Error('asleep'));
    expect((await sam.call('GET', '/accounts')).status).toBe(500);
    expect((await sam.call('GET', '/accounts')).status).toBe(200);
    expect(error).toHaveBeenCalled();
  });
});

async function link(call: Call) {
  const started = await call('POST', '/bank/links', { redirectOrigin: 'https://budget.test' });
  const url = new URL(started.body.link);
  const callback = new URL((await testApp.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
  const path = `/bank/links/${String(callback.searchParams.get('state'))}/complete`;
  const code = callback.searchParams.get('code');
  const first = await call('POST', path, { code });
  return first.status === 409 ? call('POST', path, { code }) : first;
}

const quickSync = async () => ((await (await testApp.cron('quick-sync')).response.json()) as { results: unknown[] }).results;

const synced = () =>
  logs.filter((line) => line.startsWith('[sync] Quick sync {')).map((line) => /"person":"([^"]+)","why":"([^"]+)"/.exec(line)!.slice(1));

describe('each person’s bank', () => {
  const own = { clientId: 'sams-client', clientSecret: 'sams-secret' };

  it('needs a Monzo client of their own, which is kept encrypted', async () => {
    const sam = await add('Sam');
    expect((await sam.call('GET', '/bank/status')).body).toEqual({ enabled: false });
    expect((await sam.call('PUT', '/me/monzo-client', { clientId: ' ', clientSecret: 'x' })).status).toBe(400);
    expect((await sam.call('PUT', '/me/monzo-client', own)).body.ownMonzoClient).toBe(true);
    expect((await sam.call('GET', '/bank/status')).body).toEqual({ enabled: true });
    const person = (await testApp.people.find(sam.id))!;
    expect(person.monzoClient).not.toContain('sams');
    expect(testApp.people.monzoClientOf(person)).toEqual(own);
    expect(new People({ db: testApp.database.db, appPassword: 'secret', authSecret: 'another' }).me(person).ownMonzoClient).toBe(false);
    expect(new Seal('monzo-client', 'another').open(person.monzoClient as string)).toBeNull();
    expect((await testApp.call('PUT', '/me/monzo-client', own)).status).toBe(400);
  });

  it('sends their webhooks to their own address, into their own budget', async () => {
    const sam = await add('Sam');
    await sam.call('PUT', '/me/monzo-client', own);
    expect((await link(sam.call)).status).toBe(200);
    const payment = {
      type: 'transaction.created',
      data: {
        account_id: 'acc_mock_monzo',
        id: 'tx_new',
        amount: -450,
        created: NOW.toISOString(),
        settled: NOW.toISOString(),
        description: 'CAFE',
      },
    };
    const theirs = webhookSecret('auth-secret', sam.id);
    expect(theirs).not.toBe(webhookSecret('auth-secret'));
    expect((await testApp.send('POST', `/webhooks/monzo/${theirs}`, payment)).body).toEqual({ imported: 1 });
    expect((await testApp.send('POST', `/webhooks/monzo/${webhookSecret('auth-secret')}`, payment)).body).toEqual({ ignored: true });
    expect((await testApp.send('POST', '/webhooks/monzo/made-up', payment)).status).toBe(403);
    expect((await testApp.call('GET', '/transactions')).body.items).toEqual([]);
  });
  let time: number;
  const later = (ms: number) => {
    time += ms;
    testApp.setNow(new Date(time));
    logs.length = 0;
  };
  beforeEach(() => {
    time = NOW.getTime();
  });

  it('is synced when its own money moves, and with the others when the database is awake anyway', async () => {
    const sam = await add('Sam');
    await sam.call('PUT', '/me/monzo-client', own);
    await link(sam.call);
    expect(await quickSync()).toHaveLength(1);
    expect(synced()).toEqual([
      ['owner', 'nothing to compare with'],
      [sam.id, 'nothing to compare with'],
    ]);
    later(MINUTE);
    expect((await testApp.cron('quick-sync')).quiet).toBe(true);
    const kim = await add('Kim');
    later(MINUTE);
    expect((await testApp.cron('quick-sync')).quiet).toBe(true);
    await testApp.monzoMock.request('/mock/pots/pot_mock_holiday/payments', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Train Co', amount: '-20.00' }),
    });
    later(MINUTE);
    await quickSync();
    expect(synced()).toEqual([
      [sam.id, 'money moved'],
      [kim.id, 'nothing to compare with'],
    ]);
    later(58 * MINUTE);
    await quickSync();
    expect(synced().map(([, why]) => why)).toEqual([
      'none for a while',
      'soon due, along with someone else',
      'soon due, along with someone else',
    ]);
    await testApp.call('DELETE', `/users/${sam.id}`);
    later(60 * MINUTE);
    await quickSync();
    expect(synced().map(([id]) => id)).toEqual(['owner', kim.id]);
    later(MINUTE);
    expect((await testApp.cron('quick-sync')).quiet).toBe(true);
  });

  it('failing doesn’t stop anyone else’s, by the minute or by the day', async () => {
    const sam = await add('Sam');
    const broken = vi.spyOn(testApp.bank, 'accountsWithPots').mockRejectedValue(new Error('broken'));
    await quickSync();
    expect(logs).toContain('[sync] Quick sync failed {"person":"owner","error":"broken"}');
    expect(synced()).toEqual([[sam.id, 'nothing to compare with']]);
    broken.mockRestore();
    later(9 * MINUTE);
    expect((await testApp.cron('quick-sync')).quiet).toBe(true);
    later(MINUTE);
    await quickSync();
    expect(synced()).toEqual([['owner', 'none for a while']]);

    vi.spyOn(testApp.bank, 'syncAll').mockRejectedValue(new Error('broken'));
    const daily = (await (await testApp.cron('sync')).response.json()) as { people: { person: string }[] };
    expect(daily.people).toEqual([
      { person: 'owner', error: 'broken' },
      { person: sam.id, results: [] },
    ]);
  });

  it('has nobody to forget when nothing is kept yet', async () => {
    await testApp.watch?.keepOnly([]);
    expect(await testApp.watch?.due()).toBeTypeOf('function');
  });
});
