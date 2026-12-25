import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, conditionsToQuery, type Condition } from '@budget/core';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MonzoClient, MonzoError } from '../src/monzo/client.ts';
import { createTestApp, ownersReport } from './helpers.ts';

/** A query from the conditions rules and schedules had before the query language. */
const q = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let m: TestApp;

beforeEach(async () => {
  m = await createTestApp({ cronSecret: 'cron-secret' });
});

afterEach(async () => {
  await m.close();
});

/** Links the mock Monzo account, approving access on the second try as the app asks. */
async function link(): Promise<string> {
  const started = await m.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
  const url = new URL(started.body.link);
  const callback = new URL((await m.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
  const reference = callback.searchParams.get('state') as string;
  const code = callback.searchParams.get('code');
  expect((await m.call('POST', `/bank/links/${reference}/complete`, { code })).status).toBe(409);
  return (await m.call('POST', `/bank/links/${reference}/complete`, { code })).body.accountIds[0];
}

/** The app's balance for the account and for each of its pots' accounts. */
async function balances() {
  const accounts = (await m.call('GET', '/accounts')).body as { name: string; balance: number; pot: unknown }[];
  return Object.fromEntries(accounts.map((account) => [account.pot ? account.name : 'main', account.balance]));
}

async function potBalances() {
  const response = await m.monzoMock.request('/pots', { headers: { authorization: `Bearer ${await token()}` } });
  const { pots } = (await response.json()) as { pots: { name: string; balance: number }[] };
  return Object.fromEntries(pots.map((pot) => [pot.name, pot.balance]));
}

/** A working access token for reading the mock directly. */
async function token(): Promise<string> {
  const { EncryptedTokenStore } = await import('../src/token-store.ts');
  const [link] = (await m.repository.bankLinks.linkedAccounts()).map((account) => account.bankLinkId);
  return ((await new EncryptedTokenStore(m.repository.bankLinks, 'auth-secret').load(link as string)) as { accessToken: string })
    .accessToken;
}

async function setUpBudget() {
  const payroll = (await m.call('GET', '/transactions')).body.items.find(
    (transaction: { payee: string }) => transaction.payee === 'ACME Payroll',
  );
  await m.call('PATCH', `/transactions/${String(payroll.id)}`, { categoryId: INCOME_CATEGORY_ID });
  const bills = (await m.call('POST', '/groups', { name: 'Bills' })).body;
  await m.call('PATCH', `/groups/${String(bills.id)}`, { potId: 'pot_mock_bills' });
  const fun = (await m.call('POST', '/groups', { name: 'Fun' })).body;
  const rent = (await m.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
  const holiday = (await m.call('POST', '/categories', { groupId: fun.id, name: 'Holiday' })).body;
  const games = (await m.call('POST', '/categories', { groupId: fun.id, name: 'Games' })).body;
  await m.call('PATCH', `/categories/${String(holiday.id)}`, { potId: 'pot_mock_holiday' });
  for (const [month, category, amount] of [
    ['2026-12', rent.id, 50000],
    ['2026-12', holiday.id, 20000],
    ['2026-12', games.id, 1000],
    ['2027-01', rent.id, 30000],
  ] as const) {
    expect((await m.call('PUT', `/budget/${month}/categories/${String(category)}`, { amount })).status).toBe(200);
  }
  return { rent, holiday };
}

describe('pots', () => {
  it('shows the transfers it would make, makes them once switched on, and stops at the first failure', async () => {
    const accountId = await link();
    const { rent, holiday } = await setUpBudget();

    let status = (await m.call('GET', '/pots')).body;
    expect(status.settings).toEqual({
      keepInAccount: 10000,
      accountId,
      laterPotId: null,
      enabled: false,
      rolloverDays: 0,
      autoBudgetOnIncome: false,
      hiddenPotIds: [],
      potMinimums: {},
    });
    expect(status.accounts).toEqual([{ id: accountId, name: 'Monzo Current Account ••1234' }]);
    expect(status.pots.map((pot: { name: string }) => pot.name)).toEqual(['Holiday', 'Bills', 'Later']);
    expect(status.error).toBeNull();
    expect(status.plan.transfers).toEqual([
      { potId: 'pot_mock_holiday', name: 'Holiday', amount: 10000 },
      { potId: 'pot_mock_bills', name: 'Bills', amount: 50000 },
    ]);

    expect((await m.call('PATCH', '/pots/settings', { laterPotId: 'pot_mock_later' })).body.laterPotId).toBe('pot_mock_later');
    expect((await m.call('PATCH', '/pots/settings', { rolloverDays: 99 })).status).toBe(400);

    // Switched off, nothing moves.
    let run = (await m.call('POST', '/pots/sync')).body;
    expect(run.live).toBe(false);
    expect(run.made).toEqual([]);
    expect(run.plan.transfers.map((transfer: { amount: number }) => transfer.amount)).toEqual([10000, 30000, 50000]);
    expect(await potBalances()).toEqual({ Holiday: 10000, Bills: 0, Later: 0, 'Old pot': 0 });

    await m.call('PATCH', '/pots/settings', { enabled: true });
    run = (await m.call('POST', '/pots/sync')).body;
    expect(run.live).toBe(true);
    expect(run.made.map((made: { amount: number; status: string }) => [made.amount, made.status])).toEqual([
      [10000, 'done'],
      [30000, 'done'],
      [50000, 'done'],
    ]);
    expect(run.made[0].dedupeId).toBe('budget:2026-12-14:pot_mock_holiday:10000:20000');
    expect(await potBalances()).toEqual({ Holiday: 20000, Bills: 50000, Later: 30000, 'Old pot': 0 });

    // The bank records the moves, which come in as transfers to the pots' accounts.
    expect((await m.call('POST', `/accounts/${accountId}/sync`)).body.imported).toBe(3);
    expect(await balances()).toEqual({ main: 30790, Holiday: 20000, Bills: 50000, Later: 30000 });
    expect((await m.call('POST', '/pots/sync')).body.made).toEqual([]);
    expect((await m.call('GET', '/pots')).body.recent).toHaveLength(3);

    // Less for rent comes out of Bills first; then Holiday wants more than the account has left,
    // so it gets only what leaves £100 in the account.
    await m.call('PUT', `/budget/2026-12/categories/${String(rent.id)}`, { amount: 40000 });
    await m.call('PUT', `/budget/2026-12/categories/${String(holiday.id)}`, { amount: 90000 });
    run = (await m.call('POST', '/pots/sync')).body;
    expect(run.made.map((made: { amount: number; status: string }) => [made.amount, made.status])).toEqual([
      [-10000, 'done'],
      [30440, 'done'],
    ]);
    expect(run.plan.heldBack).toBe(39560);
    expect(await m.bank.mainBalance(accountId)).toBe(10000);

    // A move the bank refuses stops the run there.
    await m.call('PUT', `/budget/2026-12/categories/${String(rent.id)}`, { amount: 30000 });
    await m.call('PUT', `/budget/2026-12/categories/${String(holiday.id)}`, { amount: 100000 });
    const refuse = vi.spyOn(m.bank, 'movePot').mockRejectedValueOnce(new Error('Monzo is down'));
    run = (await m.call('POST', '/pots/sync')).body;
    expect(run.made.map((made: { amount: number; status: string }) => [made.amount, made.status])).toEqual([[-10000, 'failed']]);
    expect(run.made[0].error).toBe('Monzo is down');
    refuse.mockRestore();
    status = (await m.call('GET', '/pots')).body;
    expect(status.recent[0]).toMatchObject({ amount: -10000, status: 'failed' });
  });

  it('learns a pot’s minimum when Monzo won’t take it lower, and then only takes it down to that', async () => {
    await link();
    const { holiday } = await setUpBudget();
    await m.call('PATCH', '/pots/settings', { enabled: true });
    await m.call('POST', '/pots/sync');
    expect((await potBalances()).Holiday).toBe(20000);

    // Monzo keeps £150 in Holiday, which the app doesn't know, so taking it down to £50 is refused.
    await m.monzoMock.request('/mock/pots/pot_mock_holiday/minimum', { method: 'POST', body: JSON.stringify({ minimum: '150' }) });
    await m.call('PUT', `/budget/2026-12/categories/${String(holiday.id)}`, { amount: 5000 });
    let run = (await m.call('POST', '/pots/sync')).body;
    expect(run.made.map((made: { amount: number; status: string }) => [made.amount, made.status])).toEqual([[-15000, 'failed']]);
    expect(run.made[0].error).toBe(
      'Monzo wouldn’t let this money out of Holiday, so its minimum is now £200.00. Set it lower under Monzo pots if you know it.',
    );
    let status = (await m.call('GET', '/pots')).body;
    expect(status.settings.potMinimums).toEqual({ pot_mock_holiday: 20000 });
    expect(status.plan.pots.find((pot: { potId: string }) => pot.potId === 'pot_mock_holiday')).toMatchObject({ keptByMinimum: 15000 });
    expect((await m.call('POST', '/pots/sync')).body.made).toEqual([]);

    // Set to the real minimum, it takes out what it can.
    await m.call('PATCH', '/pots/settings', { potMinimums: { pot_mock_holiday: 15000 } });
    run = (await m.call('POST', '/pots/sync')).body;
    expect(run.made.map((made: { amount: number; status: string }) => [made.amount, made.status])).toEqual([[-5000, 'done']]);
    expect((await potBalances()).Holiday).toBe(15000);
    status = (await m.call('GET', '/pots')).body;
    expect(status.plan.pots.find((pot: { potId: string }) => pot.potId === 'pot_mock_holiday')).toMatchObject({
      minimum: 15000,
      keptByMinimum: 10000,
    });
  });

  it('runs one sync at a time, so two at once don’t both move the money', async () => {
    await link();
    await setUpBudget();
    await m.call('PATCH', '/pots/settings', { enabled: true });
    const [first, second] = await Promise.all([m.call('POST', '/pots/sync'), m.call('POST', '/pots/sync')]);
    // One makes the moves; the other waits, then finds nothing left to do.
    expect([first.body.made.length, second.body.made.length].sort()).toEqual([0, 2]);
    expect(await potBalances()).toMatchObject({ Holiday: 20000, Bills: 50000 });
    expect(await m.repository.settings.getSetting('potSyncLock')).toBeNull();
  });

  it('gives up while another sync holds the lock, but not one left behind by a run that died', async () => {
    await link();
    await setUpBudget();
    await m.call('PATCH', '/pots/settings', { enabled: true });
    const { POT_SYNC_LOCK } = await import('../src/pot-sync/index.ts');
    const wait = POT_SYNC_LOCK.waitMs;
    POT_SYNC_LOCK.waitMs = 0;
    try {
      expect(await m.repository.settings.claimLock('potSyncLock', 'other', '2026-12-14T00:00:00Z', '2999-01-01T00:00:00Z')).toBe(true);
      expect((await m.call('POST', '/pots/sync')).body).toEqual({ live: true, busy: true, plan: null, made: [] });
      expect(await potBalances()).toMatchObject({ Bills: 0 });
      // With time to wait, it waits for the other to finish.
      POT_SYNC_LOCK.waitMs = wait;
      const waited = m.call('POST', '/pots/sync');
      await new Promise((resolve) => setTimeout(resolve, 100));
      await m.repository.settings.releaseLock('potSyncLock', 'other');
      expect((await waited).body.made).toHaveLength(2);
      await m.repository.settings.setSetting('potSyncLock', { token: 'dead', until: '2000-01-01T00:00:00Z' });
      expect((await m.call('POST', '/pots/sync')).body.made).toEqual([]);
      expect(await m.repository.settings.getSetting('potSyncLock')).toBeNull();
    } finally {
      POT_SYNC_LOCK.waitMs = wait;
    }
  });

  it('reports pots it cannot read, and runs from the daily cron', async () => {
    expect((await m.call('GET', '/pots')).body).toMatchObject({ settings: { accountId: null }, accounts: [], plan: null });
    await link();
    const cron = async () =>
      ownersReport<{ pots: { error?: string } }>(
        await m.app.request('/api/cron/sync', { headers: { authorization: 'Bearer cron-secret' } }),
      );
    expect((await cron()).pots).toMatchObject({ live: false, made: [] });

    const all = (await m.call('GET', '/pots/all')).body;
    expect(all.hiddenPotIds).toEqual([]);
    expect(all.accounts).toEqual([
      expect.objectContaining({
        accountName: expect.any(String),
        error: null,
        pots: expect.arrayContaining([expect.objectContaining({ id: 'pot_mock_bills', name: 'Bills' })]),
      }),
    ]);
    await m.call('PATCH', '/pots/settings', { hiddenPotIds: ['pot_mock_bills'] });
    expect((await m.call('GET', '/pots/all')).body.hiddenPotIds).toEqual(['pot_mock_bills']);

    // Each time the bank returns no pots, or can't be read, it's logged, to find out why pots vanish.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const none = vi.spyOn(MonzoClient.prototype, 'pots').mockResolvedValue([]);
    expect((await m.call('GET', '/pots/all')).body.accounts[0].pots).toEqual([]);
    expect((await m.call('GET', '/pots')).body.pots).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(4);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^The bank returned no pots for account .* \(Monzo Current Account/));
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^Monzo listed 0 pots for its account .*, 0 of them deleted$/));
    none.mockRestore();

    await m.monzoMock.request('/mock/expire', { method: 'POST' });
    expect((await m.call('GET', '/pots/all')).body.accounts).toEqual([
      expect.objectContaining({ pots: [], error: expect.stringMatching(/re-approve/) }),
    ]);
    const status = (await m.call('GET', '/pots')).body;
    expect(status.plan).toBeNull();
    expect(status.error).toMatch(/re-approve/);
    expect((await cron()).pots.error).toMatch(/re-approve/);
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/^Couldn’t read the pots for account .*re-approve/));
    warn.mockRestore();
    error.mockRestore();
  });

  it('moves a new month’s money at midnight in London, summer and winter, or that many days early', async () => {
    await link();
    const { rent } = await setUpBudget();
    const night = async (at: string) => {
      m.setNow(new Date(at));
      return ownersReport<{ pots?: { made: { amount: number }[] } }>((await m.cron('midnight')).response);
    };
    expect((await m.cron('midnight', 'wrong')).response.status).toBe(403);

    // Switched off, nothing moves.
    await m.call('PATCH', '/pots/settings', { laterPotId: 'pot_mock_later' });
    expect(await night('2027-01-01T00:00:10Z')).toEqual({ results: [] });

    m.setNow(new Date('2026-12-31T12:00:00Z'));
    await m.call('PATCH', '/pots/settings', { enabled: true });
    await m.call('POST', '/pots/sync');
    expect(await potBalances()).toMatchObject({ Bills: 50000, Later: 30000 });

    // In winter 23:00 UTC is still the month before, and midnight is the new one.
    expect(await night('2026-12-31T23:00:10Z')).toEqual({ results: [] });
    expect((await night('2027-01-01T00:00:10Z')).pots?.made.length).toBeGreaterThan(0);
    expect(await potBalances()).toMatchObject({ Bills: 80000, Later: 0 });
    // Other nights do nothing.
    expect(await night('2027-01-02T00:00:10Z')).toEqual({ results: [] });

    // In summer midnight is 23:00 UTC.
    await m.call('PUT', `/budget/2027-07/categories/${String(rent.id)}`, { amount: 1000 });
    m.setNow(new Date('2027-06-30T12:00:00Z'));
    await m.call('POST', '/pots/sync');
    expect(await potBalances()).toMatchObject({ Bills: 80000, Later: 1000 });
    expect((await night('2027-06-30T23:00:10Z')).pots?.made).toHaveLength(2);
    expect(await potBalances()).toMatchObject({ Bills: 81000, Later: 0 });
    expect(await night('2027-07-01T00:00:10Z')).toEqual({ results: [] });

    // Two days early, it moves as the 30th begins.
    await m.call('PUT', `/budget/2027-08/categories/${String(rent.id)}`, { amount: 2000 });
    await m.call('PATCH', '/pots/settings', { rolloverDays: 2 });
    expect(await night('2027-07-28T23:00:10Z')).toEqual({ results: [] });
    expect((await night('2027-07-29T23:00:10Z')).pots).toBeDefined();
    expect(await potBalances()).toMatchObject({ Bills: 83000, Later: 0 });
    expect(await night('2027-07-31T23:00:10Z')).toEqual({ results: [] });
  });

  it('shows money moved in and out of a pot as a transfer, in the account and in the pot', async () => {
    const accountId = await link();
    await m.bank.movePot(accountId, 'pot_mock_holiday', -2500, 'out');
    await m.call('POST', `/accounts/${accountId}/sync`);
    const holiday = (await m.call('GET', '/accounts')).body.find((account: { name: string }) => account.name === 'Holiday');
    const moves = (await m.call('GET', `/transactions?accountId=${String(holiday.id)}`)).body.items;
    expect(
      moves.map((move: { amount: number; categoryId: string; transferAccountId: string }) => [
        move.amount,
        move.categoryId,
        move.transferAccountId,
      ]),
    ).toEqual([
      [-2500, TRANSFER_CATEGORY_ID, accountId],
      [10000, TRANSFER_CATEGORY_ID, accountId],
    ]);
    const main = (await m.call('GET', `/transactions?accountId=${accountId}`)).body.items.filter(
      (item: { originalPayee?: string }) => item.originalPayee === 'Holiday',
    );
    expect(main.map((move: { amount: number; transferAccountId: string }) => [move.amount, move.transferAccountId])).toEqual([
      [2500, holiday.id],
      [-10000, holiday.id],
    ]);
    expect(await balances()).toEqual({ main: 123290, Holiday: 7500, Bills: 0, Later: 0 });
    expect((await m.call('GET', '/accounts')).body.find((account: { id: string }) => account.id === holiday.id)).toMatchObject({
      balance: 7500,
      bankBalance: 7500,
    });
  });

  it('takes a bill paid from a pot out of the account, after moving the money there from the pot', async () => {
    const accountId = await link();
    const bill = (name: string, listMove = false) =>
      m.monzoMock.request('/mock/transactions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ amount: '-15.00', name, potId: 'pot_mock_bills', listMove }),
      });
    await bill('Water Co');
    // The bill, and the move out of the pot that paid it, which Monzo doesn't list.
    expect((await m.call('POST', `/accounts/${accountId}/sync`)).body.imported).toBe(2);
    const fromPot = (await m.call('GET', `/transactions?accountId=${accountId}&potId=pot_mock_bills`)).body.items;
    expect(
      fromPot.map((item: { payee: string; amount: number; categoryId: string | null }) => [item.payee, item.amount, item.categoryId]),
    ).toEqual(
      expect.arrayContaining([
        ['Water Co', -1500, null],
        ['Transfer', 1500, TRANSFER_CATEGORY_ID],
      ]),
    );
    expect(fromPot).toHaveLength(2);
    expect((await m.call('GET', `/transactions?potId=pot_mock_holiday`)).body.items).toHaveLength(1);
    expect(await balances()).toEqual({ main: 120790, Holiday: 10000, Bills: -1500, Later: 0 });

    // When Monzo does list the move, it's that move; syncing again adds nothing.
    await bill('Gas Co', true);
    expect((await m.call('POST', `/accounts/${accountId}/sync`)).body.imported).toBe(2);
    expect((await m.call('POST', `/accounts/${accountId}/sync`)).body.imported).toBe(0);
    expect(await balances()).toEqual({ main: 120790, Holiday: 10000, Bills: -3000, Later: 0 });
    expect(await potBalances()).toMatchObject({ Bills: -3000 });
  });

  it('doesn’t count a payment twice once it’s in the ledger while the bank still has it pending', async () => {
    const accountId = await link();
    const account = async () => (await m.call('GET', '/accounts')).body.find((item: { id: string }) => item.id === accountId);
    const before = await account();
    expect(before.bankBalance).toBe(before.balance);
    const [pending] = (await m.call('GET', '/pending')).body;
    expect((await m.call('POST', `/pending/${accountId}/${String(pending.importId)}/settle`)).status).toBe(200);
    await m.call('POST', `/accounts/${accountId}/sync`);
    const after = await account();
    expect(after.balance).toBe(before.balance - 350);
    expect(after.bankBalance).toBe(after.balance);
  });

  it('keeps a category chosen for a pending payment, and gives it to the transaction when it settles', async () => {
    const accountId = await link();
    const group = (await m.call('POST', '/groups', { name: 'Everyday' })).body;
    const coffee = (await m.call('POST', '/categories', { groupId: group.id, name: 'Coffee' })).body;
    const [pending] = (await m.call('GET', '/pending')).body;
    const path = `/pending/${accountId}/${String(pending.importId)}`;
    const choose = (body: Record<string, unknown>) => m.call('PUT', path, body);
    expect((await choose({ categoryId: coffee.id, transferAccountId: null })).body).toMatchObject({
      categoryId: coffee.id,
      transferAccountId: null,
    });

    // Refused: a split, a missing category, a transfer without its category or to the same account, a missing payment.
    expect((await choose({ categoryId: 'split', transferAccountId: null })).status).toBe(400);
    expect((await choose({ categoryId: 'missing', transferAccountId: null })).status).toBe(404);
    expect((await choose({ categoryId: coffee.id, transferAccountId: accountId })).status).toBe(400);
    expect((await choose({ categoryId: 'transfer', transferAccountId: accountId })).status).toBe(400);
    expect((await m.call('PUT', `/pending/${accountId}/missing`, { categoryId: null, transferAccountId: null })).status).toBe(404);

    // Still pending after another sync, it keeps the category.
    await m.call('POST', `/accounts/${accountId}/sync`);
    expect((await m.call('GET', '/pending')).body).toEqual([expect.objectContaining({ categoryId: coffee.id })]);

    await m.monzoMock.request('/mock/settle', { method: 'POST' });
    await m.call('POST', `/accounts/${accountId}/sync`);
    expect((await m.call('GET', '/pending')).body).toEqual([]);
    const settled = (await m.call('GET', '/transactions')).body.items.find((tx: { payee: string }) => tx.payee === 'Coffee Cart');
    expect(settled).toMatchObject({ amount: -350, categoryId: coffee.id });
  });

  it('applies a new rule to pending payments, but not to ones you chose', async () => {
    const accountId = await link();
    const group = (await m.call('POST', '/groups', { name: 'Everyday' })).body;
    const coffee = (await m.call('POST', '/categories', { groupId: group.id, name: 'Coffee' })).body;
    const [pending] = (await m.call('GET', '/pending')).body;
    expect(pending.categoryId).toBeNull();
    // No rule matches it yet.
    await m.call('POST', '/rules/apply');
    expect((await m.call('GET', '/pending')).body[0].categoryId).toBeNull();
    await m.call('POST', '/rules', {
      name: 'Coffee',
      query: q([{ type: 'text', field: 'payee', operator: 'contains', value: 'coffee' }]),
      categoryId: coffee.id,
    });
    expect((await m.call('POST', '/rules/apply')).body.categorised).toBeGreaterThanOrEqual(1);
    expect((await m.call('GET', '/pending')).body).toEqual([expect.objectContaining({ categoryId: coffee.id, chosen: false })]);
    // Applying again changes nothing, and your own choice stays.
    await m.call('PUT', `/pending/${accountId}/${String(pending.importId)}`, { categoryId: null, transferAccountId: null });
    await m.call('POST', '/rules/apply');
    expect((await m.call('GET', '/pending')).body).toEqual([expect.objectContaining({ categoryId: null, chosen: true })]);
  });

  it('categorises pending payments by rules and scheduled transactions, until you choose', async () => {
    const accountId = await link();
    const group = (await m.call('POST', '/groups', { name: 'Everyday' })).body;
    const coffee = (await m.call('POST', '/categories', { groupId: group.id, name: 'Coffee' })).body;
    const treats = (await m.call('POST', '/categories', { groupId: group.id, name: 'Treats' })).body;
    const contains = (value: string) => [{ type: 'text', field: 'payee', operator: 'contains', value }];
    await m.call('POST', '/rules', { name: 'Coffee', query: q(contains('coffee')), categoryId: coffee.id });
    const daily = (
      await m.call('POST', '/recurring', {
        name: 'Daily coffee',
        frequency: 'weekly',
        categoryId: null,
        query: q(contains('coffee')),
        amount: -350,
        anchorDate: '2026-12-01',
      })
    ).body;
    await m.call('POST', `/accounts/${accountId}/sync`);
    const [pending] = (await m.call('GET', '/pending')).body;
    expect(pending).toMatchObject({ categoryId: coffee.id, recurringId: daily.id, chosen: false });

    // Your own choice outlasts the rules at the next sync, and goes with it when it settles.
    await m.call('PUT', `/pending/${accountId}/${String(pending.importId)}`, { categoryId: treats.id, transferAccountId: null });
    await m.call('POST', `/accounts/${accountId}/sync`);
    expect((await m.call('GET', '/pending')).body).toEqual([
      expect.objectContaining({ categoryId: treats.id, chosen: true, recurringId: daily.id }),
    ]);
    await m.monzoMock.request('/mock/settle', { method: 'POST' });
    await m.call('POST', `/accounts/${accountId}/sync`);
    const settled = (await m.call('GET', '/transactions')).body.items.find((tx: { payee: string }) => tx.payee === 'Coffee Cart');
    expect(settled).toMatchObject({ categoryId: treats.id, recurringId: daily.id });
  });

  it('makes a pending payment a transfer when it settles, unless the category or account went', async () => {
    const accountId = await link();
    const cash = (await m.call('POST', '/accounts', { name: 'Cash', type: 'cash', balance: 0 })).body;
    const group = (await m.call('POST', '/groups', { name: 'Everyday' })).body;
    const gone = (await m.call('POST', '/categories', { groupId: group.id, name: 'Gone' })).body;
    const [pending] = (await m.call('GET', '/pending')).body;
    const path = `/pending/${accountId}/${String(pending.importId)}`;

    // A category deleted while the payment was pending isn't used.
    await m.call('PUT', path, { categoryId: gone.id, transferAccountId: null });
    await m.call('DELETE', `/categories/${String(gone.id)}`);
    expect([...(await m.repository.pending.pendingChoices(accountId))]).toEqual([]);

    // Nor is a transfer whose other account was deleted.
    const other = (await m.call('POST', '/accounts', { name: 'Other', type: 'cash', balance: 0 })).body;
    await m.call('PUT', path, { categoryId: 'transfer', transferAccountId: other.id });
    await m.call('DELETE', `/accounts/${String(other.id)}`);
    expect([...(await m.repository.pending.pendingChoices(accountId))]).toEqual([]);

    expect((await m.call('PUT', path, { categoryId: 'transfer', transferAccountId: cash.id })).status).toBe(200);
    await m.monzoMock.request('/mock/settle', { method: 'POST' });
    await m.call('POST', `/accounts/${accountId}/sync`);
    const [side] = (await m.call('GET', `/transactions?accountId=${String(cash.id)}`)).body.items;
    expect(side).toMatchObject({ amount: 350, categoryId: 'transfer', transferAccountId: accountId });
  });

  it('keeps an account chosen for pots, and falls back when it goes', async () => {
    const accountId = await link();
    await m.call('PATCH', '/pots/settings', { accountId: 'gone' });
    expect((await m.call('GET', '/pots')).body.settings.accountId).toBe(accountId);
    await m.call('PATCH', '/pots/settings', { accountId });
    expect((await m.call('GET', '/pots')).body.settings.accountId).toBe(accountId);
  });

  it('refuses pots for an account without them, and passes on what the bank refuses', async () => {
    const accountId = await link();
    const manual = (await m.call('POST', '/accounts', { name: 'Cash', type: 'cash', balance: 0 })).body;
    await expect(m.bank.pots(manual.id)).rejects.toThrow('That account has no pots the app can use.');
    await expect(m.bank.movePot(accountId, 'pot_missing', 100, 'a')).rejects.toBeInstanceOf(MonzoError);
    await expect(m.bank.movePot(accountId, 'pot_mock_bills', -100, 'b')).rejects.toThrow(/Insufficient funds/);
    await m.bank.movePot(accountId, 'pot_mock_bills', 100, 'c');
    await m.bank.movePot(accountId, 'pot_mock_bills', 100, 'c');
    expect((await potBalances()).Bills).toBe(100);
  });
});

describe('pots as accounts', () => {
  const db = () => (m.repository as unknown as { db: { execute: (query: unknown) => Promise<unknown> } }).db;

  it('moves what was in a pot before its history began out of the account, once, when the pot is new to the app', async () => {
    const accountId = await link();
    // As the app was before pots had accounts: none for them, and the account counting what's in them.
    await db().execute(sql`delete from transactions where account_id = ${accountId} and category_id = 'transfer'`);
    await db().execute(sql`delete from accounts where pot_of = ${accountId}`);
    await m.repository.settings.setSetting('potOpenings', []);
    expect(await balances()).toEqual({ main: 130790 });

    // Long enough after the move into the holiday pot that Monzo no longer shares it.
    m.setNow(new Date('2027-03-25T12:00:00Z'));
    await m.repository.bankLinks.markSynced(accountId, '2027-03-25T11:00:00Z');
    await m.call('POST', `/accounts/${accountId}/sync`);
    expect(await balances()).toEqual({ main: 120790, Holiday: 10000, Bills: 0, Later: 0 });
    const [opening] = (await m.call('GET', `/transactions?accountId=${accountId}`)).body.items.filter(
      (item: { categoryId: string }) => item.categoryId === TRANSFER_CATEGORY_ID,
    );
    expect(opening).toMatchObject({ payee: 'Transfer', originalPayee: 'Starting balance', amount: -10000, date: '2026-12-10' });
    // Only once.
    await m.call('POST', `/accounts/${accountId}/sync`);
    expect(await balances()).toEqual({ main: 120790, Holiday: 10000, Bills: 0, Later: 0 });
    // An account with nothing in it yet would open its pots on the day.
    const cash = (await m.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
    expect(await m.repository.accounts.firstDate(cash.id, '2027-03-25')).toBe('2027-03-25');
  });

  it('counts a new account’s pots out of its starting balance, and keeps a deleted pot money moved through, closed', async () => {
    const { pots, transactions } = MonzoClient.prototype;
    // More is in the holiday pot than moves into it Monzo lists, and money moved through a pot since deleted.
    vi.spyOn(MonzoClient.prototype, 'pots').mockImplementation(async function (this: MonzoClient, ...args) {
      return (await pots.apply(this, args)).map((pot) => (pot.id === 'pot_mock_holiday' ? { ...pot, balance: 15000 } : pot));
    });
    vi.spyOn(MonzoClient.prototype, 'transactions').mockImplementation(async function (this: MonzoClient, ...args) {
      const old = (id: string, amount: number) => ({
        id,
        amount,
        created: '2026-12-01T09:00:00Z',
        settled: '2026-12-01T09:00:00Z',
        currency: 'GBP',
        notes: '',
        description: 'pot_mock_old',
        scheme: 'uk_retail_pot',
        metadata: { pot_id: 'pot_mock_old' },
      });
      return [...(await transactions.apply(this, args)), old('tx_old_in', -700), old('tx_old_out', 700)];
    });
    await link();
    vi.restoreAllMocks();
    expect(await balances()).toEqual({ main: 120790, Holiday: 15000, Bills: 0, Later: 0, 'Old pot': 0 });
    expect((await m.call('GET', '/accounts')).body.find((account: { name: string }) => account.name === 'Old pot')).toMatchObject({
      closed: true,
    });
  });
});

describe('Monzo pot transfers from earlier versions', () => {
  const potTransfer = (importId: string, amount: number) => ({ importId, date: '2026-12-12', amount, payee: 'Monzo pot', memo: '' });
  const balance = async () => (await m.call('GET', '/accounts')).body[0].balance;

  it('are removed on the next sync, and the starting balance corrected to match the bank', async () => {
    const accountId = await link();
    // Earlier versions counted the account without its pots: £100 less.
    await m.repository.imports.importTransactions(accountId, [potTransfer('old-1', -5000)]);
    await m.repository.statements.adjustStartingBalance(accountId, -10000, '2026-12-14');
    expect(await balance()).toBe(105790);
    await m.call('POST', `/accounts/${accountId}/sync`);
    expect(await balance()).toBe(120790);

    // Without a starting balance, one is added.
    const start = (await m.call('GET', '/transactions')).body.items.find(
      (transaction: { payee: string }) => transaction.payee === 'Starting balance',
    );
    await m.call('DELETE', `/transactions/${String(start.id)}`);
    await m.repository.imports.importTransactions(accountId, [potTransfer('old-2', -1)]);
    expect(await balance()).toBe(90789);
    await m.call('POST', `/accounts/${accountId}/sync`);
    expect(await balance()).toBe(120790);

    // Nothing changes when the balance already matches.
    await m.repository.imports.importTransactions(accountId, [potTransfer('old-3', 0)]);
    await m.call('POST', `/accounts/${accountId}/sync`);
    expect(await balance()).toBe(120790);
  });

  it('adds a starting balance on the given day when the account has nothing else', async () => {
    const manual = (await m.call('POST', '/accounts', { name: 'Cash', type: 'cash', balance: 0 })).body;
    await m.repository.statements.adjustStartingBalance(manual.id, 2500, '2026-12-14');
    expect((await m.call('GET', `/transactions?accountId=${String(manual.id)}`)).body.items).toMatchObject([
      { payee: 'Starting balance', date: '2026-12-14', amount: 2500, categoryId: INCOME_CATEGORY_ID },
    ]);
  });
});

describe('unlinking and deleting accounts', () => {
  it('unlinks an account, keeping it and its transactions, and forgets the bank access', async () => {
    const accountId = await link();
    const [linkId] = (await m.repository.bankLinks.linkedAccounts()).map((account) => account.bankLinkId);
    const before = (await m.call('GET', '/transactions')).body.items.length;

    // A card payment that hasn't settled is listed apart, and counts towards nothing.
    expect((await m.call('GET', '/pending')).body).toEqual([
      {
        accountId,
        importId: expect.any(String),
        date: expect.any(String),
        amount: -350,
        payee: 'Coffee Cart',
        memo: '',
        categoryId: null,
        transferAccountId: null,
        chosen: false,
        recurringId: null,
      },
    ]);
    expect((await m.call('GET', `/pending?accountId=${accountId}`)).body).toHaveLength(1);
    expect((await m.call('GET', '/pending?accountId=other')).body).toEqual([]);

    const unlinked = (await m.call('POST', `/accounts/${accountId}/unlink`)).body;
    expect((await m.call('GET', '/pending')).body).toEqual([]);
    expect(unlinked).toMatchObject({ id: accountId, bank: null, balance: 120790 });
    // Its pots stop syncing too.
    expect((await m.call('GET', '/accounts')).body.map((account: { bank: unknown }) => account.bank)).toEqual([null, null, null, null]);
    expect((await m.call('GET', '/transactions')).body.items).toHaveLength(before);
    await expect(m.repository.bankLinks.getBankLink(linkId as string)).rejects.toThrow(/not found/);
    expect(await m.repository.bankLinks.getBankToken(linkId as string)).toBeNull();
    expect((await m.call('GET', '/pots')).body.accounts).toEqual([]);
    expect((await m.call('POST', `/accounts/${accountId}/sync`)).status).toBe(404);

    // Unlinking a manual account changes nothing; a missing one is reported.
    expect((await m.call('POST', `/accounts/${accountId}/unlink`)).status).toBe(200);
    expect((await m.call('POST', '/accounts/missing/unlink')).status).toBe(404);

    // Linking the same bank account again picks the account back up.
    expect(await link()).toBe(accountId);
    expect((await m.call('GET', '/accounts')).body).toHaveLength(4);
  });

  it('keeps the bank access while another account still uses it', async () => {
    const accountId = await link();
    const [linkId] = (await m.repository.bankLinks.linkedAccounts()).map((account) => account.bankLinkId);
    await m.repository.bankLinks.createLinkedAccount({
      externalId: 'acc_second',
      name: 'Second',
      currency: 'GBP',
      bankLinkId: linkId as string,
    });
    await m.call('POST', `/accounts/${accountId}/unlink`);
    expect((await m.repository.bankLinks.getBankLink(linkId as string)).id).toBe(linkId);
  });

  it('makes a move again when it’s undone and then needed again the same day', async () => {
    await link();
    const { holiday } = await setUpBudget();
    await m.call('PATCH', '/pots/settings', { enabled: true });
    await m.call('POST', '/pots/sync');
    const assign = async (amount: number) => {
      await m.call('PUT', `/budget/2026-12/categories/${String(holiday.id)}`, { amount });
      return (await m.call('POST', '/pots/sync')).body.made.map((made: { dedupeId: string }) =>
        made.dedupeId.split(':').slice(3).join(':'),
      );
    };
    expect(await assign(25000)).toEqual(['20000:25000']);
    expect(await assign(20000)).toEqual(['25000:20000']);
    expect(await assign(25000)).toEqual(['20000:25000#2']);
    expect((await potBalances()).Holiday).toBe(25000);
    expect(await assign(20000)).toEqual(['25000:20000#2']);
    expect(await assign(25000)).toEqual(['20000:25000#3']);
    expect((await potBalances()).Holiday).toBe(25000);

    // Told the balance from before that move, it asks for the same one, which the bank ignores.
    const pots = await m.bank.pots((await m.call('GET', '/pots')).body.settings.accountId);
    vi.spyOn(m.bank, 'pots').mockResolvedValueOnce(pots.map((pot) => (pot.name === 'Holiday' ? { ...pot, balance: 20000 } : pot)));
    expect((await m.call('POST', '/pots/sync')).body.made[0].dedupeId).toMatch(/:20000:25000#3$/);
    expect((await potBalances()).Holiday).toBe(25000);
  });

  it('deletes a linked account with its transactions and bank access', async () => {
    const accountId = await link();
    const [linkId] = (await m.repository.bankLinks.linkedAccounts()).map((account) => account.bankLinkId);
    const manual = (await m.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
    // A transfer from the cash to a pot loses its other side with the pot.
    const pot = (await m.call('GET', '/accounts')).body.find((account: { name: string }) => account.name === 'Holiday');
    const toPot = (
      await m.call('POST', '/transactions', {
        accountId: manual.id,
        date: '2026-12-14',
        amount: -500,
        payee: 'Pot',
        categoryId: TRANSFER_CATEGORY_ID,
        transferAccountId: pot.id,
      })
    ).body;
    expect((await m.call('DELETE', `/accounts/${accountId}`)).status).toBe(200);
    expect((await m.call('GET', `/transactions?accountId=${String(manual.id)}`)).body.items).toEqual([
      expect.objectContaining({ id: toPot.id, categoryId: null, transferAccountId: null }),
    ]);
    expect((await m.call('GET', '/accounts')).body.map((account: { id: string }) => account.id)).toEqual([manual.id]);
    await expect(m.repository.bankLinks.getBankLink(linkId as string)).rejects.toThrow(/not found/);
  });
});
