import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MonzoClient, MonzoError, type MonzoTransaction } from '../src/monzo/client.ts';
import { MonzoProvider } from '../src/monzo/provider.ts';
import { createTestApp, NOW } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
interface Item {
  id: string;
  accountId: string;
  payee: string;
  amount: number;
  categoryId: string | null;
}

let m: TestApp;
let monzo: string;

beforeEach(async () => {
  m = await createTestApp({ providers: ['monzo'], cronSecret: 'cron-secret' });
  monzo = await link();
  // The database dates accounts by the real clock, not the test's.
  const { db } = m.repository as unknown as { db: { execute: (query: unknown) => Promise<unknown> } };
  await db.execute(sql`update accounts set created_at = ${NOW.toISOString()} where pot_of is not null`);
  // Payments are made after the app has the pots.
  at('2026-12-14T13:00:00Z');
});

afterEach(async () => {
  vi.restoreAllMocks();
  await m.close();
});

/** When payments from now on are made, as the mock dates them all the same. */
let paidAt = '';
const at = (time: string) => {
  paidAt = time;
  m.setNow(new Date(Date.parse(time) + 60_000));
};

/** Links the mock Monzo account, approving access on the second try as the app asks. */
async function link(): Promise<string> {
  const started = await m.call('POST', '/bank/links', { institutionId: 'monzo', redirectOrigin: 'http://localhost:5173' });
  const url = new URL(started.body.link);
  const callback = new URL((await m.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
  const path = `/bank/links/${callback.searchParams.get('state')}/complete`;
  const code = callback.searchParams.get('code');
  expect((await m.call('POST', path, { code })).status).toBe(409);
  return (await m.call('POST', path, { code })).body.accountIds[0];
}

const post = (path: string, body: unknown = {}) =>
  m.monzoMock.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Pays by card from a pot, which only the account behind the pot lists. */
async function pay(name: string, amount: string, { pot = 'holiday', pending = false } = {}) {
  expect((await post(`/mock/pots/pot_mock_${pot}/payments`, { name, amount, pending })).status).toBe(201);
}

const sync = async () => (await m.call('POST', `/accounts/${monzo}/sync`)).body;
const accounts = async () =>
  (await m.call('GET', '/accounts')).body as { id: string; name: string; balance: number; bankBalance: number; pot: unknown }[];
const account = async (name: string) => (await accounts()).find((candidate) => candidate.pot && candidate.name === name)!;
const ledger = async (name: string) =>
  ((await m.call('GET', `/transactions?accountId=${(await account(name)).id}`)).body.items as Item[]).map((item) => [
    item.payee,
    item.amount,
    item.categoryId,
  ]);

async function category(name: string, potId: string) {
  const group = (await m.call('POST', '/groups', { name })).body;
  const made = (await m.call('POST', '/categories', { groupId: group.id, name })).body;
  await m.call('PATCH', `/categories/${made.id}`, { potId });
  return made.id as string;
}

/** The mock dates payments by its own clock, which stays still, so they're listed at the time they were made here. */
function onTheClock() {
  const { transactions } = MonzoClient.prototype;
  vi.spyOn(MonzoClient.prototype, 'transactions').mockImplementation(async function (this: MonzoClient, token, accountId, since) {
    if (!accountId.startsWith('acc_pot_')) return transactions.call(this, token, accountId, since);
    const listed = await transactions.call(this, token, accountId, '2026-12-01T00:00:00Z');
    return listed.map((payment) => ({ ...payment, created: paidAt })).filter((payment) => payment.created >= since);
  });
}

describe('card payments made from a pot', () => {
  beforeEach(onTheClock);

  it('come into the pot’s ledger at the next sync, once, and count as spending', async () => {
    const trips = await category('Trips', 'pot_mock_holiday');
    await m.call('POST', '/rules', { name: 'Trains', query: 'payee = "Train Co"', categoryId: trips });
    await pay('Train Co', '-20.00');
    expect((await sync()).imported).toBe(1);
    expect(await ledger('Holiday')).toEqual([
      ['Train Co', -2000, trips],
      ['Transfer', 10000, TRANSFER_CATEGORY_ID],
    ]);
    expect(await account('Holiday')).toMatchObject({ balance: 8000, bankBalance: 8000 });
    expect((await sync()).imported).toBe(0);
    expect((await account('Holiday')).balance).toBe(8000);
    // The account they weren't paid from is untouched.
    const main = (await accounts()).find((candidate) => candidate.id === monzo)!;
    expect(main.balance).toBe(main.bankBalance);
  });

  it('show as pending until they settle, keeping the category chosen meanwhile', async () => {
    const trips = await category('Trips', 'pot_mock_holiday');
    await pay('Hotel', '-30.00', { pending: true });
    expect((await sync()).imported).toBe(0);
    const { id } = await account('Holiday');
    const [pending] = (await m.call('GET', `/pending?accountId=${id}`)).body;
    expect(pending).toMatchObject({ payee: 'Hotel', amount: -3000 });
    // The bank has taken it from the pot; the ledger waits, and the two still agree.
    expect(await account('Holiday')).toMatchObject({ balance: 10000, bankBalance: 10000 });

    await m.call('PUT', `/pending/${id}/${pending.importId}`, { categoryId: trips, transferAccountId: null });
    await post('/mock/settle');
    expect((await sync()).imported).toBeGreaterThan(0);
    expect((await ledger('Holiday'))[0]).toEqual(['Hotel', -3000, trips]);
    expect((await m.call('GET', `/pending?accountId=${id}`)).body).toEqual([]);
    expect(await account('Holiday')).toMatchObject({ balance: 7000, bankBalance: 7000 });
  });

  it('aren’t taken off twice when settled by hand first', async () => {
    await pay('Hotel', '-30.00', { pending: true });
    await sync();
    const { id } = await account('Holiday');
    const [pending] = (await m.call('GET', `/pending?accountId=${id}`)).body;
    await m.call('POST', `/pending/${id}/${pending.importId}/settle`);
    await sync();
    expect(await account('Holiday')).toMatchObject({ balance: 7000, bankBalance: 7000 });
  });

  it('become the one typed in by hand, when there is one', async () => {
    const { id } = await account('Holiday');
    const trips = await category('Trips', 'pot_mock_holiday');
    await m.call('POST', '/transactions/by-hand', {
      accountId: id,
      date: '2026-12-14',
      payee: 'Train',
      amount: -2000,
      categoryId: trips,
      splits: [],
    });
    await pay('Train Co', '-20.00');
    await sync();
    expect((await ledger('Holiday'))[0]).toEqual(['Train', -2000, trips]);
    expect((await account('Holiday')).balance).toBe(8000);
  });

  it('are never taken for a move of the same amount, whichever comes first', async () => {
    await m.bank.movePot(monzo, 'pot_mock_holiday', -1500, 'before');
    await sync();
    await pay('Museum', '-15.00');
    await sync();
    expect(await account('Holiday')).toMatchObject({ balance: 7000, bankBalance: 7000 });
    await pay('Gallery', '-12.00');
    await sync();
    await m.bank.movePot(monzo, 'pot_mock_holiday', -1200, 'after');
    await sync();
    expect(await account('Holiday')).toMatchObject({ balance: 4600, bankBalance: 4600 });
    expect((await ledger('Holiday')).filter(([, , categoryId]) => categoryId === null).map(([payee]) => payee)).toEqual(
      expect.arrayContaining(['Museum', 'Gallery']),
    );
  });

  it('from before the app had the pot are left in its starting balance', async () => {
    paidAt = '2026-12-14T11:00:00Z';
    await pay('Old Shop', '-5.00');
    await sync();
    expect((await ledger('Holiday')).map(([payee]) => payee)).toEqual(['Transfer']);
  });

  it('are brought in before pots are synced, so the money isn’t put back', async () => {
    const trips = await category('Trips', 'pot_mock_holiday');
    await m.call('POST', '/rules', { name: 'Trains', query: 'payee = "Train Co"', categoryId: trips });
    await m.call('PUT', `/budget/2026-12/categories/${trips}`, { amount: 10000 });
    await m.call('PATCH', '/pots/settings', { enabled: true });
    expect((await m.call('POST', '/pots/sync')).body.made).toEqual([]);

    await pay('Train Co', '-20.00');
    expect((await m.call('POST', '/pots/payments')).body).toEqual({ imported: 1 });
    expect((await m.call('GET', '/pots')).body.plan.transfers).toEqual([]);
    at('2026-12-14T14:00:00Z');
    await pay('Train Co', '-10.00');
    expect((await m.call('POST', '/pots/sync')).body.made).toEqual([]);
    expect((await account('Holiday')).balance).toBe(7000);
  });

  it('wait for a sync that says where the bank keeps them', async () => {
    const { db } = m.repository as unknown as { db: { execute: (query: unknown) => Promise<unknown> } };
    await db.execute(sql`delete from settings where key = 'potBankAccounts'`);
    await pay('Train Co', '-20.00');
    expect((await m.call('POST', '/pots/payments')).body).toEqual({ imported: 0 });
    expect((await sync()).imported).toBe(1);
  });

  it('go with the bank when the account is unlinked', async () => {
    await pay('Hotel', '-30.00', { pending: true });
    await sync();
    const { id } = await account('Holiday');
    await m.call('POST', `/accounts/${monzo}/unlink`);
    expect((await m.call('GET', `/pending?accountId=${id}`)).body).toEqual([]);
  });
});

describe('when Monzo doesn’t play along', () => {
  it('syncs without a pot’s payments when Monzo refuses them, still linked', async () => {
    const { transactions } = MonzoClient.prototype;
    vi.spyOn(MonzoClient.prototype, 'transactions').mockImplementation(async function (this: MonzoClient, token, accountId, since) {
      if (accountId.startsWith('acc_pot_')) throw new MonzoError(403, '{"code":"forbidden.verification_required"}');
      return transactions.call(this, token, accountId, since);
    });
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    expect((await sync()).imported).toBe(0);
    expect(info).toHaveBeenCalledWith(expect.stringContaining('forbidden.verification_required'));
    expect((await m.call('GET', '/accounts')).body.find((item: { id: string }) => item.id === monzo).bank.status).toBe('linked');
  });

  it('passes on other failures, and has nothing to bring in without an account for pots', async () => {
    vi.spyOn(MonzoProvider.prototype, 'potPayments').mockRejectedValue(new Error('offline'));
    expect((await m.call('POST', '/pots/payments')).status).toBe(500);
    await m.call('DELETE', `/accounts/${monzo}`);
    expect((await m.call('POST', '/pots/payments')).body).toEqual({ imported: 0 });
  });

  it('takes only card payments from the account behind a pot, stuck ones too', async () => {
    const payment = (id: string, changes: Partial<MonzoTransaction>): MonzoTransaction => ({
      id,
      created: '2026-12-13T09:00:00Z',
      settled: '2026-12-13T09:00:00Z',
      amount: -100,
      currency: 'GBP',
      description: id.toUpperCase(),
      scheme: 'mastercard',
      ...changes,
    });
    const client = {
      transactions: async () => [
        payment('paid', {}),
        payment('waiting', { settled: '' }),
        payment('stuck', { settled: '', created: '2026-11-20T09:00:00Z' }),
        payment('declined', { decline_reason: 'OTHER' }),
        payment('check', { settled: '', amount: 0 }),
        payment('move', { scheme: 'uk_retail_pot' }),
        payment('unknown', { scheme: undefined }),
      ],
    } as unknown as MonzoClient;
    const tokens = { load: async () => ({ accessToken: 'a', refreshToken: 'r', expiresAt: Infinity, userId: 'u' }), save: async () => {} };
    const provider = new MonzoProvider(client, tokens, () => Date.parse('2026-12-14T12:00:00Z'));
    const read = await provider.potPayments({ id: 'pot_1', potAccountId: 'acc_1' }, '2026-11-01T00:00:00Z', 'link');
    expect(read?.settled.map(({ importId, potId }) => [importId, potId])).toEqual([
      ['paid', 'pot_1'],
      ['stuck', 'pot_1'],
    ]);
    expect(read?.pending.map(({ importId }) => importId)).toEqual(['waiting']);

    const offline = { transactions: () => Promise.reject(new Error('offline')) } as unknown as MonzoClient;
    await expect(
      new MonzoProvider(offline, tokens).potPayments({ id: 'pot_1', potAccountId: 'acc_1' }, '2026-11-01T00:00:00Z', 'link'),
    ).rejects.toThrow('offline');
  });
});
