import { INCOME_CATEGORY_ID, conditionsToQuery, type Condition } from '@budget/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

/** A query from the conditions rules and schedules had before the query language. */
const q = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;

afterEach(async () => {
  await t.close();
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
    await t.call('PUT', `/budget/2026-01/categories/${gym.id}/target`, { amount: 4000 });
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
    const started = await t.call('POST', '/bank/links', { institutionId: 'monzo', redirectOrigin: 'http://localhost:5173' });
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
    t = await createTestApp({ providers: ['monzo'], cronSecret: 'cron-secret' });
    const accountId = await link();
    const payroll = (await t.call('GET', '/transactions')).body.items.find(
      (transaction: { payee: string }) => transaction.payee === 'ACME Payroll',
    );
    await t.call('PATCH', `/transactions/${payroll.id}`, { categoryId: INCOME_CATEGORY_ID });
    const bills = (await t.call('POST', '/groups', { name: 'Bills' })).body;
    const rent = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
    await t.call('PUT', `/budget/2026-01/categories/${rent.id}/target`, { amount: 50000 });

    // Switched off, income changes nothing.
    await pay('10');
    expect((await t.call('POST', `/accounts/${accountId}/sync`)).body).toEqual({ accountId, imported: 1, income: 1 });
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
    expect(all.results).toEqual([{ accountId, imported: 1, income: 1 }]);
    // With a pay day, later periods get rent too.
    expect(all.autoBudget.periods.length).toBeGreaterThan(1);
    await pay('13');
    const cron = (await (await t.app.request('/api/cron/sync', { headers: { authorization: 'Bearer cron-secret' } })).json()) as {
      autoBudget: { assigned: number; pots: unknown };
      pots: unknown;
    };
    expect(cron.autoBudget.assigned).toBe(1300);
    expect(cron.pots).toEqual(cron.autoBudget.pots);
  });

  it('reports a pot sync that fails afterwards', async () => {
    t = await createTestApp({ providers: ['monzo'] });
    await link();
    await t.monzoMock.request('/mock/expire', { method: 'POST' });
    expect((await t.call('POST', '/budget/auto')).body.pots.error).toMatch(/re-approve/);
  });
});
