import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { assigned, pay, testApp } from '#test/support/autobudget-fixtures.ts';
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
    const rent = await testApp.call.body('POST', '/categories', {
      groupId: bills.id,
      name: 'Rent',
    });
    const gym = await testApp.call.body('POST', '/categories', { groupId: bills.id, name: 'Gym' });
    await testApp.call('PUT', `/budget/2026-01/categories/${gym.id}/target`, { amount: 4000 });
    for (const date of ['2026-11-03', '2026-12-03']) {
      await testApp.call('POST', '/transactions', {
        accountId: account.id,
        date,
        amount: -3500,
        payee: 'PureGym',
        categoryId: gym.id,
      });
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
    expect(before.map((line) => [line.name, line.scheduled, line.billsShort])).toEqual([
      [
        'Rent',
        [
          {
            recurringId: anyText,
            name: 'Rent',
            date: '2026-12-20',
            amount: -100_000,
            status: 'due',
          },
        ],
        100_000,
      ],
      [
        'Gym',
        [{ recurringId: anyText, name: 'Gym', date: '2026-12-03', amount: -3500, status: 'paid' }],
        0,
      ],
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
  expect(all.results).toEqual([
    {
      accountId,
      imported: 1,
      income: [{ date: '2026-12-14', payee: 'Mystery Ltd', amount: 1200 }],
    },
  ]);
  expect(all.autoBudget!.periods.length).toBeGreaterThan(1);
};

describe('auto budget when income arrives', () => {
  it('runs after a sync brings in income, when switched on', async () => {
    const accountId = await targetWithIncome();
    await incomeLeftAlone(accountId);
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    expect(await testApp.call.body('POST', `/accounts/${accountId}/sync`)).toEqual({
      accountId,
      imported: 0,
    });
    await pay('11');
    const synced = await testApp.call.body('POST', `/accounts/${accountId}/sync`);
    expect(synced.autoBudget).toMatchObject({ assigned: 50_000 });
    expect(await assigned('2026-12')).toEqual({ Rent: 50_000 });
    await everyAccountSynced(accountId);
    await pay('13');
    const cron = await ownersReport<{
      autoBudget: { assigned: number; pots: unknown };
      pots: unknown;
    }>(
      await testApp.app.request('/api/cron/sync', {
        headers: { authorization: 'Bearer cron-secret' },
      }),
    );
    expect(cron.autoBudget.assigned).toBe(1300);
    expect(cron.pots).toEqual(cron.autoBudget.pots);
  });

  it('reports a pot sync that fails afterwards', async () => {
    await linkMonzo(testApp);
    await testApp.monzoMock.request('/mock/expire', { method: 'POST' });
    const { pots } = await testApp.call.body('POST', '/budget/auto');
    expect(pots).toHaveProperty('error', expect.stringMatching(/re-approve/));
  });
});
