import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it, vi } from 'bun:test';
import { assigned, pay, runs, testApp } from '#test/support/autobudget-fixtures.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { anyText } from '#test/support/matchers.ts';
import { ownersReport } from '#test/support/owners-report.ts';
import { queryOf } from '#test/support/query-of.ts';

const contains = (value: string) => [{ type: 'text', field: 'payee', operator: 'contains', value }];

describe('auto budget', () => {
  it('funds scheduled payments and targets with what there is to assign, and saves it', async () => {
    const account = await testApp.call.body('POST', '/accounts', {
      name: 'Current',
      type: 'current',
      startingBalance: 200_000,
      startingDate: '2026-12-01',
    });
    const bills = await testApp.call.body('POST', '/groups', { name: 'Bills' });
    const rent = await testApp.call.body('POST', '/categories', { groupId: bills.id, name: 'Rent' });
    const gym = await testApp.call.body('POST', '/categories', { groupId: bills.id, name: 'Gym' });
    await testApp.call('PUT', `/budget/2026-01/categories/${gym.id}/target`, { amount: 4000 });
    for (const date of ['2026-11-03', '2026-12-03']) {
      await testApp.call('POST', '/transactions', { accountId: account.id, date, amount: -3500, payee: 'PureGym', categoryId: gym.id });
    }
    await testApp.call('POST', '/recurring', {
      name: 'Gym',
      frequency: 'monthly',
      categoryId: gym.id,
      query: queryOf(contains('gym')),
      amount: -3500,
      anchorDate: '2026-12-03',
    });
    await testApp.call('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      categoryId: rent.id,
      query: queryOf(contains('landlord')),
      amount: -100_000,
      anchorDate: '2026-12-20',
    });
    await testApp.call('POST', '/recurring', {
      name: 'Pay',
      frequency: 'monthly',
      categoryId: null,
      query: queryOf(contains('acme')),
      amount: 250_000,
      anchorDate: '2026-12-28',
      isSalary: true,
    });

    const { groups } = await testApp.call.body('GET', '/budget/2026-12');
    const before = groups[0]!.categories;
    expect(before.map((line) => [line.name, line.scheduled, line.billsShort])).toEqual<unknown>([
      ['Rent', [{ recurringId: anyText, name: 'Rent', date: '2026-12-20', amount: -100_000, status: 'due' }], 100_000],
      ['Gym', [{ recurringId: anyText, name: 'Gym', date: '2026-12-03', amount: -3500, status: 'paid' }], 0],
    ]);

    const run = await testApp.call.body('POST', '/budget/auto');
    expect(run.assigned).toBe(196_500);
    expect(run.left).toBe(0);
    expect(run.periods).toHaveLength(2);
    expect(run.pots).toEqual({ live: false, plan: null, made: [] });
    expect(await assigned('2026-12')).toEqual({ Rent: 100_000, Gym: 4000 });
    expect(await assigned('2027-01')).toEqual({ Rent: 89_000, Gym: 3500 });
  });
});

const targetWithIncome = async () => {
  const accountId = await linkMonzo(testApp);
  const { items } = await testApp.call.body('GET', '/transactions');
  const payroll = items.find((transaction) => transaction.payee === 'ACME Payroll');
  await testApp.call('PATCH', `/transactions/${payroll!.id}`, { categoryId: INCOME_CATEGORY_ID });
  const bills = await testApp.call.body('POST', '/groups', { name: 'Bills' });
  const rent = await testApp.call.body('POST', '/categories', { groupId: bills.id, name: 'Rent' });
  await testApp.call('PUT', `/budget/2026-01/categories/${rent.id}/target`, { amount: 50_000 });
  return accountId;
};

const incomeLeftAlone = async (accountId: string) => {
  await pay('10');
  expect(await testApp.call.body('POST', `/accounts/${accountId}/sync`)).toEqual({
    accountId,
    imported: 1,
    income: [{ date: '2026-12-14', payee: 'ACME Payroll', amount: 1000 }],
  });
  expect(await assigned('2026-12')).toEqual({ Rent: 0 });
};

const everyAccountSynced = async (accountId: string) => {
  await testApp.call('POST', '/recurring', {
    name: 'Bonus',
    frequency: 'monthly',
    categoryId: null,
    query: queryOf([{ type: 'amount', direction: 'inflow', min: 1200, max: 1200 }]),
    amount: 1200,
    anchorDate: '2026-12-14',
    isSalary: true,
  });
  await testApp.monzoMock.request('/mock/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ amount: '12', name: 'Mystery Ltd', date: '2026-12-14' }),
  });
  const all = await testApp.call.body('POST', '/bank/sync');
  expect(all.results).toEqual([{ accountId, imported: 1, income: [{ date: '2026-12-14', payee: 'Mystery Ltd', amount: 1200 }] }]);
  expect(all.autoBudget!.periods.length).toBeGreaterThan(1);
};

const waitUntil = (time: string) => {
  testApp.setNow(new Date(`2026-12-14T${time}:00Z`));
};

describe('auto budget when income arrives', () => {
  it('runs after a sync brings in income, when switched on', async () => {
    const accountId = await targetWithIncome();
    await incomeLeftAlone(accountId);
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    expect(await testApp.call.body('POST', `/accounts/${accountId}/sync`)).toEqual({ accountId, imported: 0 });
    await pay('11');
    const synced = await testApp.call.body('POST', `/accounts/${accountId}/sync`);
    expect(synced.autoBudget).toMatchObject({ assigned: 50_000 });
    expect(await assigned('2026-12')).toEqual({ Rent: 50_000 });
    await everyAccountSynced(accountId);
    await pay('13');
    const cron = await ownersReport<{ autoBudget: { assigned: number; pots: unknown }; pots: unknown }>(
      await testApp.app.request('/api/cron/sync', { headers: { authorization: 'Bearer cron-secret' } }),
    );
    expect(cron.autoBudget.assigned).toBe(1300);
    expect(cron.pots).toEqual(cron.autoBudget.pots);
  });

  it('shares out income from a sync by hand that then failed, and still says that it failed', async () => {
    const accountId = await targetWithIncome();
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await pay('10');
    const marking = vi.spyOn(testApp.repository.bankLinks, 'markSynced').mockRejectedValue(new Error('offline'));
    expect(await testApp.call.status('POST', `/accounts/${accountId}/sync`)).toBe(500);
    marking.mockRestore();
    expect(await assigned('2026-12')).toEqual({ Rent: 50_000 });
    expect(await runs()).toMatchObject({
      runs: [{ trigger: { kind: 'income', via: 'sync', income: [{ amount: 1000 }] }, status: 'done' }],
    });
  });

  it('shares it out on the next sync when it couldn’t the first time', async () => {
    const accountId = await targetWithIncome();
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await pay('10');
    const assigning = vi.spyOn(testApp.repository.assignments, 'addToAssigned').mockRejectedValueOnce(new Error('offline'));
    expect(await testApp.call.status('POST', `/accounts/${accountId}/sync`)).toBe(500);
    assigning.mockRestore();
    expect(await assigned('2026-12')).toEqual({ Rent: 0 });
    await pay('11');
    waitUntil('12:05');
    await testApp.call.body('POST', '/bank/sync');
    expect(await assigned('2026-12')).toEqual({ Rent: 50_000 });
    expect(await runs()).toMatchObject({
      runs: [{ trigger: { kind: 'income', income: [{ amount: 1000 }, { amount: 1100 }] }, status: 'done' }, { status: 'failed' }],
    });
    expect(await testApp.call.body('POST', '/bank/sync')).not.toHaveProperty('autoBudget');
  });

  it('gives up on the same income after three failures, but not on what comes in next', async () => {
    const accountId = await targetWithIncome();
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await pay('10');
    const assigning = vi.spyOn(testApp.repository.assignments, 'addToAssigned').mockRejectedValue(new Error('offline'));
    const syncAt = (time: string) => {
      waitUntil(time);
      return testApp.call.status('POST', `/accounts/${accountId}/sync`);
    };
    expect([await syncAt('12:01'), await syncAt('12:02'), await syncAt('12:03'), await syncAt('12:04')]).toEqual([500, 500, 500, 200]);
    assigning.mockRestore();
    expect(await runs()).toHaveProperty('runs.length', 3);
    await pay('11');
    expect(await syncAt('12:05')).toBe(200);
    expect(await runs()).toMatchObject({ runs: [{ trigger: { income: [{ amount: 1100 }] }, status: 'done' }, {}, {}, {}] });
  });

  it('reports a pot sync that fails afterwards', async () => {
    await linkMonzo(testApp);
    await testApp.monzoMock.request('/mock/expire', { method: 'POST' });
    const { pots } = await testApp.call.body('POST', '/budget/auto');
    expect(pots).toHaveProperty('error', expect.stringMatching(/re-approve/));
  });
});
