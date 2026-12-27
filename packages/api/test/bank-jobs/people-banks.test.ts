import { afterEach, describe, expect, it, vi } from 'vitest';
import { OWNER_ID, webhookSecret } from '#src/auth.ts';
import { People } from '#src/people.ts';
import { Seal } from '#src/seal.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { NOW } from '#test/support/now.ts';
import { add, type Call, testApp } from '#test/support/people-fixtures.ts';
import { perTest } from '#test/support/per-test.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const MINUTE = 60_000;

const seeded = perTest(() => ({ logs: captureLog(), time: NOW.getTime() }));

async function link(call: Call) {
  const started = await call('POST', '/bank/links', { redirectOrigin: 'https://budget.test' });
  const url = new URL(started.body.link);
  const { headers } = await testApp.monzoMock.request(`${url.pathname}${url.search}`);
  const callback = new URL(headers.get('location') as string);
  const path = `/bank/links/${String(callback.searchParams.get('state'))}/complete`;
  const code = callback.searchParams.get('code');
  const first = await call('POST', path, { code });
  return first.status === 409 ? call('POST', path, { code }) : first;
}

const quickSync = async () => {
  const { response } = await testApp.cron('quick-sync');
  return ((await response.json()) as { results: unknown[] }).results;
};

const synced = () =>
  seeded.logs
    .filter((line) => line.startsWith('[sync] Quick sync {'))
    .map((line) => /"person":"([^"]+)","why":"([^"]+)"/.exec(line)!.slice(1));

const later = (ms: number) => {
  seeded.time += ms;
  testApp.setNow(new Date(seeded.time));
  seeded.logs.length = 0;
};

const thirdPersonJoins = async (sam: { id: string }) => {
  const kim = await add('Kim');
  later(MINUTE);
  expect(await testApp.cron('quick-sync')).toHaveProperty('quiet', true);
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
  return kim;
};

describe('each person’s bank', () => {
  const own = { clientId: 'sams-client', clientSecret: 'sams-secret' };

  it('needs a Monzo client of their own, which is kept encrypted', async () => {
    const sam = await add('Sam');
    expect(await sam.call.body('GET', '/bank/status')).toEqual({ enabled: false });
    expect(
      await sam.call.status('PUT', '/me/monzo-client', { clientId: ' ', clientSecret: 'x' }),
    ).toBe(400);
    expect(await sam.call.body('PUT', '/me/monzo-client', own)).toHaveProperty(
      'ownMonzoClient',
      true,
    );
    expect(await sam.call.body('GET', '/bank/status')).toEqual({ enabled: true });
    const person = (await testApp.people.find(sam.id))!;
    expect(person.monzoClient).not.toContain('sams');
    expect(testApp.people.monzoClientOf(person)).toEqual(own);
    expect(
      new People({ db: testApp.database.db, appPassword: 'secret', authSecret: 'another' }).me(
        person,
      ).ownMonzoClient,
    ).toBe(false);
    expect(new Seal('monzo-client', 'another').open(person.monzoClient as string)).toBeNull();
    expect(await testApp.call.status('PUT', '/me/monzo-client', own)).toBe(400);
  });

  it('sends their webhooks to their own address, into their own budget', async () => {
    const sam = await add('Sam');
    await sam.call('PUT', '/me/monzo-client', own);
    expect(await link(sam.call)).toHaveProperty('status', 200);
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
    expect(theirs).not.toBe(webhookSecret('auth-secret', OWNER_ID));
    expect(await testApp.send.body('POST', `/webhooks/monzo/${theirs}`, payment)).toEqual({
      imported: 1,
    });
    expect(
      await testApp.send.body(
        'POST',
        `/webhooks/monzo/${webhookSecret('auth-secret', OWNER_ID)}`,
        payment,
      ),
    ).toEqual({
      ignored: true,
    });
    expect(await testApp.send.status('POST', '/webhooks/monzo/made-up', payment)).toBe(403);
    expect(await testApp.call.body('GET', '/transactions')).toHaveProperty('items', []);
  });

  const twoPeopleSynced = async () => {
    const sam = await add('Sam');
    await sam.call('PUT', '/me/monzo-client', own);
    await link(sam.call);
    expect(await quickSync()).toHaveLength(1);
    expect(synced()).toEqual([
      ['owner', 'nothing to compare with'],
      [sam.id, 'nothing to compare with'],
    ]);
    return sam;
  };

  it('is synced when its own money moves, and with the others when the database is awake anyway', async () => {
    const sam = await twoPeopleSynced();
    later(MINUTE);
    expect(await testApp.cron('quick-sync')).toHaveProperty('quiet', true);
    const kim = await thirdPersonJoins(sam);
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
    expect(await testApp.cron('quick-sync')).toHaveProperty('quiet', true);
  });

  it('failing doesn’t stop anyone else’s, by the minute or by the day', async () => {
    const sam = await add('Sam');
    const broken = vi
      .spyOn(testApp.bank, 'accountsWithPots')
      .mockRejectedValue(new Error('broken'));
    await quickSync();
    expect(seeded.logs).toContain('[sync] Quick sync failed {"person":"owner","error":"broken"}');
    expect(synced()).toEqual([[sam.id, 'nothing to compare with']]);
    broken.mockRestore();
    later(9 * MINUTE);
    expect(await testApp.cron('quick-sync')).toHaveProperty('quiet', true);
    later(MINUTE);
    await quickSync();
    expect(synced()).toEqual([['owner', 'none for a while']]);

    vi.spyOn(testApp.bank, 'syncAll').mockRejectedValue(new Error('broken'));
    const { response } = await testApp.cron('sync');
    const daily = (await response.json()) as { people: { person: string }[] };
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
