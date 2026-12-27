import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { assigned, cron, runs, testApp } from '#test/support/autobudget-fixtures.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { including } from '#test/support/matchers.ts';

const pay = (amount: string) =>
  testApp.monzoMock.request('/mock/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ amount, name: 'ACME Payroll', date: '2026-12-14' }),
  });

const rentTarget = async () => {
  const accountId = await linkMonzo(testApp);
  const { items } = await testApp.call.body('GET', '/transactions');
  const payroll = items.find((transaction) => transaction.payee === 'ACME Payroll');
  await testApp.call('PATCH', `/transactions/${payroll!.id}`, { categoryId: INCOME_CATEGORY_ID });
  const bills = await testApp.call.body('POST', '/groups', { name: 'Bills' });
  const rent = await testApp.call.body('POST', '/categories', { groupId: bills.id, name: 'Rent' });
  await testApp.call('PUT', `/budget/2026-01/categories/${rent.id}/target`, { amount: 50_000 });
  return { rent, accountId };
};

const runByHand = async (rent: { id: string }) => {
  const manual = await testApp.call.body('POST', '/budget/auto');
  const found = await runs();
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
        assigned: 50_000,
        left: manual.left,
        periods: manual.periods,
        steps: [
          {
            month: '2026-12',
            categoryId: rent.id,
            categoryName: 'Rent',
            amount: 50_000,
            reason: {
              kind: 'target',
              date: '2026-12-31',
              rule: including({ amount: 50_000 }),
              goal: 50_000,
              had: 0,
            },
          },
        ],
        pots: null,
      },
      error: null,
    },
  ]);
};

const runsWhileAway = async () => {
  testApp.setNow(new Date('2026-12-15T06:00:00Z'));
  await pay('30');
  await pay('40');
  expect(await cron()).toHaveProperty('status', 200);
  const found = await runs();
  const [daily, synced] = found.runs;
  expect(found.unseen).toBe(2);
  expect(daily!.trigger).toEqual({
    kind: 'income',
    via: 'daily sync',
    income: [
      { date: '2026-12-14', payee: 'ACME Payroll', amount: 3000 },
      { date: '2026-12-14', payee: 'ACME Payroll', amount: 4000 },
    ],
  });
  expect(synced!.trigger).toMatchObject({ kind: 'income', via: 'sync' });
  expect(testApp.pushes.map((push) => push.payload)).toContainEqual({
    card: 'autoBudget',
    title: 'Auto budget had nothing to assign',
    body: '2 payments came in. Tap to see what it did and why.',
    url: `/history?show=auto&run=${daily!.id}`,
    badge: 5,
  });
  return { synced, daily };
};

describe('what auto budget did', () => {
  it('keeps each run, what set it off, and each amount it gave and why', async () => {
    const { rent, accountId } = await rentTarget();
    expect(await runs()).toEqual({ runs: [], running: false, unseen: 0 });
    await runByHand(rent);
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await testApp.call('POST', '/push/subscriptions', {
      endpoint: 'https://push.example/phone',
      keys: { p256dh: 'key', auth: 'auth' },
    });
    testApp.setNow(new Date('2026-12-14T12:05:00Z'));
    await pay('20');
    expect(await testApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty(
      'autoBudget.assigned',
      0,
    );
    expect(testApp.pushes).toEqual([]);
    const { synced, daily } = await runsWhileAway();
    expect(
      await testApp.call.status('POST', '/budget/auto/runs/seen', { startedAt: synced!.startedAt }),
    ).toBe(200);
    expect(await runs()).toHaveProperty('unseen', 1);
    await testApp.call('POST', '/budget/auto/runs/seen', { startedAt: daily!.startedAt });
    await testApp.call('POST', '/budget/auto/runs/seen', { startedAt: synced!.startedAt });
    expect(await runs()).toHaveProperty('unseen', 0);
    expect(
      await testApp.call.status('POST', '/budget/auto/runs/seen', { startedAt: 'yesterday' }),
    ).toBe(400);
  });

  it('tells your devices what one payment set off', async () => {
    await linkMonzo(testApp);
    const { items } = await testApp.call.body('GET', '/transactions');
    const payroll = items.find((transaction) => transaction.payee === 'ACME Payroll');
    await testApp.call('PATCH', `/transactions/${payroll!.id}`, { categoryId: INCOME_CATEGORY_ID });
    const bills = await testApp.call.body('POST', '/groups', { name: 'Bills' });
    const rent = await testApp.call.body('POST', '/categories', {
      groupId: bills.id,
      name: 'Rent',
    });
    await testApp.call('PUT', `/budget/2026-01/categories/${rent.id}/target`, { amount: 500 });
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await testApp.call('POST', '/push/subscriptions', {
      endpoint: 'https://push.example/phone',
      keys: { p256dh: 'key', auth: 'auth' },
    });
    await pay('10');
    await cron();
    expect(
      testApp.pushes.find((push) => push.payload['card'] === 'autoBudget')?.payload,
    ).toMatchObject({
      title: 'Auto budget assigned £5.00',
      body: 'ACME Payroll came in. Tap to see what it did and why.',
    });
  });

  it('takes money back from an overfunded category, saves it, and tells your devices', async () => {
    await linkMonzo(testApp);
    const { items } = await testApp.call.body('GET', '/transactions');
    const payroll = items.find((transaction) => transaction.payee === 'ACME Payroll');
    await testApp.call('PATCH', `/transactions/${payroll!.id}`, { categoryId: INCOME_CATEGORY_ID });
    const bills = await testApp.call.body('POST', '/groups', { name: 'Bills' });
    const rent = await testApp.call.body('POST', '/categories', {
      groupId: bills.id,
      name: 'Rent',
    });
    await testApp.call('PUT', `/budget/2026-01/categories/${rent.id}/target`, { amount: 500 });
    await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 2000 });
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    await testApp.call('POST', '/push/subscriptions', {
      endpoint: 'https://push.example/phone',
      keys: { p256dh: 'key', auth: 'auth' },
    });
    await pay('10');
    await cron();
    expect(await assigned('2026-12')).toEqual({ Rent: 500 });
    expect(await runs()).toHaveProperty('runs[0].outcome.steps', [
      {
        month: '2026-12',
        categoryId: rent.id,
        categoryName: 'Rent',
        amount: -1500,
        reason: { kind: 'overfunded', rule: including({ amount: 500 }), goal: 500, had: 2000 },
      },
    ]);
    expect(
      testApp.pushes.find((push) => push.payload['card'] === 'autoBudget')?.payload,
    ).toMatchObject({
      title: 'Auto budget put £15.00 back in Ready to Assign',
    });
  });

  it('says when one is running, and when one stopped before it finished', async () => {
    await testApp.repository.autoBudgetRuns.startAutoBudgetRun(
      { id: 'run-1', trigger: { kind: 'manual' }, startedAt: '2026-12-14T11:58:00.000Z' },
      30,
    );
    const found = await runs();
    expect(found.running).toBe(true);
    expect(found.runs[0]).toMatchObject({
      status: 'running',
      finishedAt: null,
      outcome: null,
      error: null,
    });

    testApp.setNow(new Date('2026-12-14T12:10:00Z'));
    const later = await runs();
    expect(later.running).toBe(false);
    expect(later.runs[0]).toMatchObject({
      status: 'failed',
      finishedAt: null,
      error: 'It stopped before it finished',
    });
  });

  it('notes what went wrong when it fails, and keeps only the latest runs', async () => {
    const failing = vi
      .spyOn(testApp.repository.budget, 'budgetInput')
      .mockRejectedValueOnce(new Error('Database is down'));
    expect(await testApp.call.status('POST', '/budget/auto')).toBe(500);
    failing.mockRestore();
    const { runs: updatedRuns } = await runs();
    expect(updatedRuns[0]).toMatchObject({
      status: 'failed',
      outcome: null,
      error: 'Database is down',
    });

    for (let index = 0; index < 32; index++) {
      const startedAt = new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString();
      await testApp.repository.autoBudgetRuns.startAutoBudgetRun(
        { id: `run-${String(index)}`, trigger: { kind: 'manual' }, startedAt },
        30,
      );
    }
    const kept = await testApp.repository.autoBudgetRuns.recentAutoBudgetRuns(100);
    expect(kept).toHaveLength(30);
    expect(kept.at(-1)?.id).toBe('run-3');
    expect(await runs()).toHaveProperty('runs.length', 10);
  });
});
