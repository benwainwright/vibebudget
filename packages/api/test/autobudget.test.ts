import { INCOME_CATEGORY_ID, conditionsToQuery, type Condition, type PotPlan } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTO_BUDGET_LOCK, potMoves } from '../src/auto-budget/index.ts';
import type { PotTransferRecord } from '../src/repository/index.ts';
import { webhookSecret } from '../src/auth.ts';
import { createTestApp, ownersReport } from './helpers.ts';

/** A query from the conditions rules and schedules had before the query language. */
const q = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;

afterEach(async () => {
  await t?.close();
});

const assigned = async (month: string) =>
  Object.fromEntries(
    (await t.call('GET', `/budget/${month}`)).body.groups.flatMap((group: { categories: { name: string; assigned: number }[] }) =>
      group.categories.map((category) => [category.name, category.assigned]),
    ),
  );

describe('auto budget', () => {
  it('funds scheduled payments and targets with what there is to assign, and saves it', async () => {
    t = await createTestApp();
    const account = (
      await t.call('POST', '/accounts', { name: 'Current', type: 'current', startingBalance: 200000, startingDate: '2026-12-01' })
    ).body;
    const bills = (await t.call('POST', '/groups', { name: 'Bills' })).body;
    const rent = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
    const gym = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Gym' })).body;
    await t.call('PUT', `/budget/2026-01/categories/${String(gym.id)}/target`, { amount: 4000 });
    for (const date of ['2026-11-03', '2026-12-03']) {
      await t.call('POST', '/transactions', { accountId: account.id, date, amount: -3500, payee: 'PureGym', categoryId: gym.id });
    }
    const contains = (value: string) => [{ type: 'text', field: 'payee', operator: 'contains', value }];
    await t.call('POST', '/recurring', {
      name: 'Gym',
      frequency: 'monthly',
      categoryId: gym.id,
      query: q(contains('gym')),
      amount: -3500,
      anchorDate: '2026-12-03',
    });
    await t.call('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      categoryId: rent.id,
      query: q(contains('landlord')),
      amount: -100000,
      anchorDate: '2026-12-20',
    });
    await t.call('POST', '/recurring', {
      name: 'Pay',
      frequency: 'monthly',
      categoryId: null,
      query: q(contains('acme')),
      amount: 250000,
      anchorDate: '2026-12-28',
      isSalary: true,
    });

    // The budget shows each category's payments this month: gym seen, rent to come.
    const before = (await t.call('GET', '/budget/2026-12')).body.groups[0].categories;
    expect(
      before.map((line: { name: string; scheduled: unknown[]; billsShort: number }) => [line.name, line.scheduled, line.billsShort]),
    ).toEqual([
      ['Rent', [{ recurringId: expect.any(String), name: 'Rent', date: '2026-12-20', amount: -100000, status: 'due' }], 100000],
      ['Gym', [{ recurringId: expect.any(String), name: 'Gym', date: '2026-12-03', amount: -3500, status: 'paid' }], 0],
    ]);

    const run = (await t.call('POST', '/budget/auto')).body;
    // £2,000 less November's unbudgeted gym: rent this month, December's overspent gym and the rest of
    // its target, January's gym payment, then most of January's rent.
    expect(run.assigned).toBe(196500);
    expect(run.left).toBe(0);
    expect(run.periods).toHaveLength(2);
    expect(run.pots).toEqual({ live: false, plan: null, made: [] });
    expect(await assigned('2026-12')).toEqual({ Rent: 100000, Gym: 4000 });
    expect(await assigned('2027-01')).toEqual({ Rent: 89000, Gym: 3500 });
  });
});

describe('auto budget when income arrives', () => {
  async function link(): Promise<string> {
    const started = await t.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
    const url = new URL(started.body.link);
    const callback = new URL((await t.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
    const reference = callback.searchParams.get('state') as string;
    const code = callback.searchParams.get('code');
    await t.call('POST', `/bank/links/${reference}/complete`, { code });
    return (await t.call('POST', `/bank/links/${reference}/complete`, { code })).body.accountIds[0];
  }
  const pay = (amount: string) =>
    t.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount, name: 'ACME Payroll', date: '2026-12-14' }),
    });

  it('runs after a sync brings in income, when switched on', async () => {
    t = await createTestApp({ cronSecret: 'cron-secret' });
    const accountId = await link();
    const payroll = (await t.call('GET', '/transactions')).body.items.find(
      (transaction: { payee: string }) => transaction.payee === 'ACME Payroll',
    );
    await t.call('PATCH', `/transactions/${String(payroll.id)}`, { categoryId: INCOME_CATEGORY_ID });
    const bills = (await t.call('POST', '/groups', { name: 'Bills' })).body;
    const rent = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
    await t.call('PUT', `/budget/2026-01/categories/${String(rent.id)}/target`, { amount: 50000 });

    // Switched off, income changes nothing.
    await pay('10');
    expect((await t.call('POST', `/accounts/${accountId}/sync`)).body).toEqual({
      accountId,
      imported: 1,
      income: [{ date: '2026-12-14', payee: 'ACME Payroll', amount: 1000 }],
    });
    expect(await assigned('2026-12')).toEqual({ Rent: 0 });

    await t.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    // No new income, no auto budget.
    expect((await t.call('POST', `/accounts/${accountId}/sync`)).body).toEqual({ accountId, imported: 0 });
    await pay('11');
    const synced = (await t.call('POST', `/accounts/${accountId}/sync`)).body;
    expect(synced.autoBudget).toMatchObject({ assigned: 50000 });
    expect(await assigned('2026-12')).toEqual({ Rent: 50000 });

    // Income matched to the salary counts too, even without the income category.
    await t.call('POST', '/recurring', {
      name: 'Bonus',
      frequency: 'monthly',
      categoryId: null,
      query: q([{ type: 'amount', direction: 'inflow', min: 1200, max: 1200 }]),
      amount: 1200,
      anchorDate: '2026-12-14',
      isSalary: true,
    });
    await t.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '12', name: 'Mystery Ltd', date: '2026-12-14' }),
    });
    const all = (await t.call('POST', '/bank/sync')).body;
    expect(all.results).toEqual([{ accountId, imported: 1, income: [{ date: '2026-12-14', payee: 'Mystery Ltd', amount: 1200 }] }]);
    // With a pay day, later periods get rent too.
    expect(all.autoBudget.periods.length).toBeGreaterThan(1);
    await pay('13');
    const cron = await ownersReport<{ autoBudget: { assigned: number; pots: unknown }; pots: unknown }>(
      await t.app.request('/api/cron/sync', { headers: { authorization: 'Bearer cron-secret' } }),
    );
    expect(cron.autoBudget.assigned).toBe(1300);
    expect(cron.pots).toEqual(cron.autoBudget.pots);
  });

  it('reports a pot sync that fails afterwards', async () => {
    t = await createTestApp();
    await link();
    await t.monzoMock.request('/mock/expire', { method: 'POST' });
    expect((await t.call('POST', '/budget/auto')).body.pots.error).toMatch(/re-approve/);
  });
});

describe('what auto budget did', () => {
  async function link(): Promise<string> {
    const started = await t.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
    const url = new URL(started.body.link);
    const callback = new URL((await t.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
    const reference = callback.searchParams.get('state') as string;
    const code = callback.searchParams.get('code');
    await t.call('POST', `/bank/links/${reference}/complete`, { code });
    return (await t.call('POST', `/bank/links/${reference}/complete`, { code })).body.accountIds[0];
  }
  const pay = (amount: string, name = 'ACME Payroll') =>
    t.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount, name, date: '2026-12-14' }),
    });
  const cron = () => t.app.request('/api/cron/sync', { headers: { authorization: 'Bearer cron-secret' } });
  const runs = async () => (await t.call('GET', '/budget/auto/runs')).body;

  it('keeps each run, what set it off, and each amount it gave and why', async () => {
    t = await createTestApp({ cronSecret: 'cron-secret' });
    const accountId = await link();
    const payroll = (await t.call('GET', '/transactions')).body.items.find(
      (transaction: { payee: string }) => transaction.payee === 'ACME Payroll',
    );
    await t.call('PATCH', `/transactions/${String(payroll.id)}`, { categoryId: INCOME_CATEGORY_ID });
    const bills = (await t.call('POST', '/groups', { name: 'Bills' })).body;
    const rent = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
    await t.call('PUT', `/budget/2026-01/categories/${String(rent.id)}/target`, { amount: 50000 });
    expect(await runs()).toEqual({ runs: [], running: false, unseen: 0 });

    // One you start yourself is kept, but isn't news.
    const manual = (await t.call('POST', '/budget/auto')).body;
    let found = await runs();
    expect(found.unseen).toBe(0);
    expect(found.runs).toEqual([
      {
        id: manual.id,
        trigger: { kind: 'manual' },
        status: 'done',
        startedAt: '2026-12-14T12:00:00.000Z',
        finishedAt: '2026-12-14T12:00:00.000Z',
        outcome: {
          available: manual.available,
          assigned: 50000,
          left: manual.left,
          periods: manual.periods,
          steps: [
            {
              month: '2026-12',
              categoryId: rent.id,
              categoryName: 'Rent',
              amount: 50000,
              reason: { kind: 'target', date: '2026-12-31', rule: expect.objectContaining({ amount: 50000 }), goal: 50000, had: 0 },
            },
          ],
          pots: null,
        },
        error: null,
      },
    ]);

    await t.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await t.call('POST', '/push/subscriptions', { endpoint: 'https://push.example/phone', keys: { p256dh: 'key', auth: 'auth' } });
    // Income you sync yourself sets it off, without a notification: you're there to see it.
    t.setNow(new Date('2026-12-14T12:05:00Z'));
    await pay('20');
    expect((await t.call('POST', `/accounts/${accountId}/sync`)).body.autoBudget.assigned).toBe(0);
    expect(t.pushes).toEqual([]);

    // The daily sync brings in two payments: your devices are told, and it's news until you've seen it.
    t.setNow(new Date('2026-12-15T06:00:00Z'));
    await pay('30');
    await pay('40');
    expect((await cron()).status).toBe(200);
    found = await runs();
    const [daily, synced] = found.runs;
    expect(found.unseen).toBe(2);
    expect(daily.trigger).toEqual({
      kind: 'income',
      via: 'daily sync',
      income: [
        { date: '2026-12-14', payee: 'ACME Payroll', amount: 3000 },
        { date: '2026-12-14', payee: 'ACME Payroll', amount: 4000 },
      ],
    });
    expect(synced.trigger).toMatchObject({ kind: 'income', via: 'sync' });
    expect(t.pushes.map((push) => push.payload)).toContainEqual({
      card: 'autoBudget',
      title: 'Auto budget had nothing to assign',
      body: '2 payments came in. Tap to see what it did and why.',
      url: `/history?show=auto&run=${String(daily.id)}`,
    });

    // Seeing the older one leaves the newer one news; seeing the newer one, then the older again, leaves none.
    expect((await t.call('POST', '/budget/auto/runs/seen', { startedAt: synced.startedAt })).status).toBe(200);
    expect((await runs()).unseen).toBe(1);
    await t.call('POST', '/budget/auto/runs/seen', { startedAt: daily.startedAt });
    await t.call('POST', '/budget/auto/runs/seen', { startedAt: synced.startedAt });
    expect((await runs()).unseen).toBe(0);
    expect((await t.call('POST', '/budget/auto/runs/seen', { startedAt: 'yesterday' })).status).toBe(400);
  });

  it('tells your devices what one payment set off', async () => {
    t = await createTestApp({ cronSecret: 'cron-secret' });
    await link();
    const payroll = (await t.call('GET', '/transactions')).body.items.find(
      (transaction: { payee: string }) => transaction.payee === 'ACME Payroll',
    );
    await t.call('PATCH', `/transactions/${String(payroll.id)}`, { categoryId: INCOME_CATEGORY_ID });
    const bills = (await t.call('POST', '/groups', { name: 'Bills' })).body;
    const rent = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
    await t.call('PUT', `/budget/2026-01/categories/${String(rent.id)}/target`, { amount: 500 });
    await t.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await t.call('POST', '/push/subscriptions', { endpoint: 'https://push.example/phone', keys: { p256dh: 'key', auth: 'auth' } });
    await pay('10');
    await cron();
    expect(t.pushes.find((push) => push.payload.card === 'autoBudget')?.payload).toMatchObject({
      title: 'Auto budget assigned £5.00',
      body: 'ACME Payroll came in. Tap to see what it did and why.',
    });
  });

  it('takes money back from an overfunded category, saves it, and tells your devices', async () => {
    t = await createTestApp({ cronSecret: 'cron-secret' });
    await link();
    const payroll = (await t.call('GET', '/transactions')).body.items.find(
      (transaction: { payee: string }) => transaction.payee === 'ACME Payroll',
    );
    await t.call('PATCH', `/transactions/${String(payroll.id)}`, { categoryId: INCOME_CATEGORY_ID });
    const bills = (await t.call('POST', '/groups', { name: 'Bills' })).body;
    const rent = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
    await t.call('PUT', `/budget/2026-01/categories/${String(rent.id)}/target`, { amount: 500 });
    await t.call('PUT', `/budget/2026-12/categories/${String(rent.id)}`, { amount: 2000 });
    await t.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await t.call('POST', '/push/subscriptions', { endpoint: 'https://push.example/phone', keys: { p256dh: 'key', auth: 'auth' } });
    await pay('10');
    await cron();
    expect(await assigned('2026-12')).toEqual({ Rent: 500 });
    expect((await runs()).runs[0].outcome.steps).toEqual([
      {
        month: '2026-12',
        categoryId: rent.id,
        categoryName: 'Rent',
        amount: -1500,
        reason: { kind: 'overfunded', rule: expect.objectContaining({ amount: 500 }), goal: 500, had: 2000 },
      },
    ]);
    expect(t.pushes.find((push) => push.payload.card === 'autoBudget')?.payload).toMatchObject({
      title: 'Auto budget put £15.00 back in Ready to Assign',
    });
  });

  it('says when one is running, and when one stopped before it finished', async () => {
    t = await createTestApp();
    await t.repository.autoBudgetRuns.startAutoBudgetRun(
      { id: 'run-1', trigger: { kind: 'manual' }, startedAt: '2026-12-14T11:58:00.000Z' },
      30,
    );
    let found = await runs();
    expect(found.running).toBe(true);
    expect(found.runs[0]).toMatchObject({ status: 'running', finishedAt: null, outcome: null, error: null });

    // The function running it timed out.
    t.setNow(new Date('2026-12-14T12:10:00Z'));
    found = await runs();
    expect(found.running).toBe(false);
    expect(found.runs[0]).toMatchObject({ status: 'failed', finishedAt: null, error: 'It stopped before it finished' });
  });

  it('notes what went wrong when it fails, and keeps only the latest runs', async () => {
    t = await createTestApp();
    const failing = vi.spyOn(t.repository.budget, 'budgetInput').mockRejectedValueOnce(new Error('Database is down'));
    expect((await t.call('POST', '/budget/auto')).status).toBe(500);
    failing.mockRestore();
    expect((await runs()).runs[0]).toMatchObject({ status: 'failed', outcome: null, error: 'Database is down' });

    for (let index = 0; index < 32; index++) {
      const startedAt = new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString();
      await t.repository.autoBudgetRuns.startAutoBudgetRun({ id: `run-${String(index)}`, trigger: { kind: 'manual' }, startedAt }, 30);
    }
    const kept = await t.repository.autoBudgetRuns.recentAutoBudgetRuns(100);
    expect(kept).toHaveLength(30);
    // The failed run is the newest, so the oldest three of these go.
    expect(kept.at(-1)?.id).toBe('run-3');
    expect((await runs()).runs).toHaveLength(10);
  });
});

describe('auto budget when a sync leaves a category overfunded', () => {
  let categories: Record<string, string>;

  /** Gym and Phone each want £20 a month, but have the £35 their bills usually come to. */
  async function setUp() {
    t = await createTestApp({ cronSecret: 'cron-secret' });
    const started = await t.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
    const url = new URL(started.body.link);
    const callback = new URL((await t.monzoMock.request(`${url.pathname}${url.search}`)).headers.get('location') as string);
    const complete = () =>
      t.call('POST', `/bank/links/${String(callback.searchParams.get('state'))}/complete`, { code: callback.searchParams.get('code') });
    await complete();
    const accountId = (await complete()).body.accountIds[0] as string;
    const bills = (await t.call('POST', '/groups', { name: 'Bills' })).body;
    categories = {};
    for (const name of ['Gym', 'Phone']) {
      const { id } = (await t.call('POST', '/categories', { groupId: bills.id, name })).body;
      categories[name] = id;
      await t.call('PUT', `/budget/2026-01/categories/${String(id)}/target`, { amount: 2000 });
      await t.call('PUT', `/budget/2026-12/categories/${String(id)}`, { amount: 3500 });
      await t.call('POST', '/recurring', {
        name,
        frequency: 'monthly',
        categoryId: id,
        query: q([{ type: 'text', field: 'payee', operator: 'contains', value: name.toLowerCase() }]),
        amount: -3500,
        anchorDate: '2026-12-14',
      });
    }
    await t.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await t.call('POST', '/push/subscriptions', { endpoint: 'https://push.example/phone', keys: { p256dh: 'key', auth: 'auth' } });
    return accountId;
  }
  const spend = (name: string, amount: string) =>
    t.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount, name, date: '2026-12-14' }),
    });
  const webhook = (id: string, description: string, amount: number, settled = '2026-12-14T09:00:00Z') =>
    t.app.request(`/api/webhooks/monzo/${webhookSecret('auth-secret')}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'transaction.created',
        data: { account_id: 'acc_mock_monzo', id, amount, created: '2026-12-14T09:00:00Z', description, settled },
      }),
    });
  const runs = async () => (await t.call('GET', '/budget/auto/runs')).body;
  const pushed = () => t.pushes.map((push) => push.payload).filter((payload) => payload.card === 'autoBudget');

  it('runs after a webhook, and tells your devices', async () => {
    await setUp();
    // Pending, it isn't in the budget yet.
    expect((await webhook('tx_gym', 'GYM', -3000, '')).status).toBe(200);
    expect((await runs()).runs).toEqual([]);

    expect((await webhook('tx_gym', 'GYM', -3000)).status).toBe(200);
    const { runs: found, unseen } = await runs();
    expect(unseen).toBe(1);
    expect(found).toHaveLength(1);
    expect(found[0].trigger).toEqual({ kind: 'overfunded', via: 'webhook', categories: [{ name: 'Gym', amount: 500 }] });
    expect(found[0].outcome.steps[0]).toMatchObject({ categoryName: 'Gym', amount: -500, reason: { kind: 'overfunded' } });
    expect(pushed()).toEqual([
      {
        card: 'autoBudget',
        title: expect.stringMatching(/^Auto budget /),
        body: 'Gym became overfunded by £5.00. Tap to see what it did and why.',
        url: `/history?show=auto&run=${String(found[0].id)}`,
      },
    ]);

    // Sent again, and a bill that comes to what was expected, change nothing.
    await webhook('tx_gym', 'GYM', -3000);
    await webhook('tx_phone', 'PHONE', -3500);
    expect((await runs()).runs).toHaveLength(1);
  });

  it('runs after a sync you start too, telling your devices', async () => {
    const accountId = await setUp();
    await spend('Gym', '-30');
    await spend('Phone', '-31');
    expect((await t.call('POST', `/accounts/${accountId}/sync`)).body.autoBudget.freed).toBe(900);
    expect((await runs()).runs[0].trigger).toEqual({
      kind: 'overfunded',
      via: 'sync',
      categories: [
        { name: 'Gym', amount: 500 },
        { name: 'Phone', amount: 400 },
      ],
    });
    expect(pushed()[0]?.body).toBe('2 categories became overfunded. Tap to see what it did and why.');
  });

  it('says so when income arrives in the same sync', async () => {
    await setUp();
    await t.call('POST', '/rules', {
      name: 'Bonus',
      query: q([{ type: 'text', field: 'payee', operator: 'contains', value: 'bonus' }]),
      categoryId: INCOME_CATEGORY_ID,
    });
    await spend('Gym', '-30');
    await spend('Bonus', '10');
    expect((await t.call('POST', '/bank/sync')).body.autoBudget.freed).toBe(500);
    expect((await runs()).runs[0].trigger.kind).toBe('income');
    expect(pushed()[0]?.body).toMatch(/^BONUS came in\. Gym became overfunded by £5\.00\. Tap/i);
  });

  it('leaves alone what you overfund yourself, and does nothing when switched off', async () => {
    const accountId = await setUp();
    await t.call('PUT', `/budget/2026-12/categories/${String(categories.Gym)}`, { amount: 9000 });
    expect((await runs()).runs).toEqual([]);
    // Neither a sync with nothing new, nor one with a bill for it, puts that right.
    await t.call('POST', `/accounts/${accountId}/sync`);
    await webhook('tx_gym', 'GYM', -3000);
    expect((await runs()).runs).toEqual([]);
    expect(await assigned('2026-12')).toMatchObject({ Gym: 9000 });

    await t.call('PATCH', '/pots/settings', { autoBudgetOnIncome: false });
    await webhook('tx_phone', 'PHONE', -3000);
    expect((await runs()).runs).toEqual([]);
    expect(pushed()).toEqual([]);
  });

  it('takes turns, so webhooks arriving at once take the money back only once', async () => {
    await setUp();
    // Another run has the lock while both come in.
    await t.repository.settings.claimLock('autoBudgetLock', 'other', '2026-12-14T00:00:00Z', '2999-01-01T00:00:00Z');
    const both = [webhook('tx_gym', 'GYM', -3000), webhook('tx_phone', 'PHONE', -3100)];
    await vi.waitFor(async () => {
      const { items } = (await t.call('GET', '/transactions')).body as { items: { payee: string }[] };
      expect(items.filter((item) => /^(gym|phone)$/i.test(item.payee))).toHaveLength(2);
    });
    await t.repository.settings.releaseLock('autoBudgetLock', 'other');
    expect((await Promise.all(both)).map((response) => response.status)).toEqual([200, 200]);
    const freed = (await runs()).runs.flatMap((run: { outcome: { steps: { categoryName: string; amount: number }[] } }) =>
      run.outcome.steps.filter((step) => step.amount < 0).map((step) => [step.categoryName, step.amount]),
    );
    expect(freed.sort()).toEqual([
      ['Gym', -500],
      ['Phone', -400],
    ]);
  });

  it('leaves it to the run before when that took the money back, and gives up when it takes too long', async () => {
    await setUp();
    const { waitMs } = AUTO_BUDGET_LOCK;
    await t.repository.settings.claimLock('autoBudgetLock', 'other', '2026-12-14T00:00:00Z', '2999-01-01T00:00:00Z');
    try {
      const claims = vi.spyOn(t.repository.settings, 'claimLock');
      const waiting = webhook('tx_gym', 'GYM', -3000);
      await vi.waitFor(() => {
        expect(claims).toHaveBeenCalled();
      });
      await t.call('PUT', `/budget/2026-12/categories/${String(categories.Gym)}`, { amount: 3000 });
      await t.repository.settings.releaseLock('autoBudgetLock', 'other');
      expect((await waiting).status).toBe(200);
      expect((await runs()).runs).toEqual([]);

      await t.repository.settings.claimLock('autoBudgetLock', 'other', '2026-12-14T00:00:00Z', '2999-01-01T00:00:00Z');
      AUTO_BUDGET_LOCK.waitMs = 0;
      expect((await webhook('tx_phone', 'PHONE', -3000)).status).toBe(200);
      const manual = await t.call('POST', '/budget/auto');
      expect(manual).toMatchObject({ status: 400, body: { error: 'Auto budget is already running. Try again in a minute.' } });
      expect((await runs()).runs).toEqual([]);
    } finally {
      AUTO_BUDGET_LOCK.waitMs = waitMs;
    }
  });
});

describe('the pots auto budget moved money between', () => {
  const plan = { pots: [{ potId: 'pot-1', name: 'Bills' }] } as unknown as PotPlan;
  const made = (potId: string, amount: number, error: string | null = null) =>
    ({ potId, amount, error, status: error ? 'failed' : 'done' }) as PotTransferRecord;

  it('names each move, and says when none could be made', () => {
    expect(potMoves({ live: false, plan, made: [] })).toBeNull();
    expect(potMoves({ error: 'Monzo is down' })).toEqual({ moves: [], error: 'Monzo is down' });
    expect(potMoves({ live: true, busy: true, plan: null, made: [] })).toEqual({
      moves: [],
      error: 'Another pot sync was still moving money',
    });
    expect(potMoves({ live: true, plan, made: [made('pot-1', 500), made('pot-2', -200, 'Refused')] })).toEqual({
      moves: [
        { name: 'Bills', amount: 500, error: null },
        { name: 'A pot', amount: -200, error: 'Refused' },
      ],
      error: null,
    });
    expect(potMoves({ live: true, plan: null, made: [made('pot-1', 100)] })?.moves[0]?.name).toBe('A pot');
  });
});
