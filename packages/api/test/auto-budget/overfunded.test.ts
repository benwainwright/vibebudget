import { INCOME_CATEGORY_ID, inTextOrder } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { OWNER_ID, webhookSecret } from '#src/auth.ts';
import { AUTO_BUDGET_LOCK } from '#src/auto-budget/auto-budgeter.ts';
import { assigned, runs, testApp } from '#test/support/autobudget-fixtures.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { textMatching } from '#test/support/matchers.ts';
import { queryOf } from '#test/support/query-of.ts';

const spend = (name: string, amount: string) =>
  testApp.monzoMock.request('/mock/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ amount, name, date: '2026-12-14' }),
  });

const webhook = async ({
  id,
  description,
  amount,
  settled = '2026-12-14T09:00:00Z',
}: {
  id: string;
  description: string;
  amount: number;
  settled?: string;
}) =>
  await testApp.app.request(`/api/webhooks/monzo/${webhookSecret('auth-secret', OWNER_ID)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'transaction.created',
      data: {
        account_id: 'acc_mock_monzo',
        id,
        amount,
        created: '2026-12-14T09:00:00Z',
        description,
        settled,
      },
    }),
  });

const pushed = () =>
  testApp.pushes.map((push) => push.payload).filter((payload) => payload['card'] === 'autoBudget');

async function setUp() {
  const accountId = await linkMonzo(testApp);
  const bills = await testApp.call.body('POST', '/groups', { name: 'Bills' });
  const categories: string[] = [];
  for (const name of ['Gym', 'Phone']) {
    const { id } = await testApp.call.body('POST', '/categories', { groupId: bills.id, name });
    categories.push(id);
    await testApp.call('PUT', `/budget/2026-01/categories/${id}/target`, { amount: 2000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${id}`, { amount: 3500 });
    await testApp.call('POST', '/recurring', {
      name,
      frequency: 'monthly',
      categoryId: id,
      query: queryOf([
        { type: 'text', field: 'payee', operator: 'contains', value: name.toLowerCase() },
      ]),
      amount: -3500,
      anchorDate: '2026-12-14',
    });
  }
  await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
  await testApp.call('POST', '/push/subscriptions', {
    endpoint: 'https://push.example/phone',
    keys: { p256dh: 'key', auth: 'auth' },
  });
  return { accountId, gym: categories[0]! };
}

describe('auto budget when a sync leaves a category overfunded', () => {
  it('runs after a webhook, and tells your devices', async () => {
    await setUp();
    expect(
      await webhook({ id: 'tx_gym', description: 'GYM', amount: -3000, settled: '' }),
    ).toHaveProperty('status', 200);
    expect(await runs()).toHaveProperty('runs', []);

    expect(await webhook({ id: 'tx_gym', description: 'GYM', amount: -3000 })).toHaveProperty(
      'status',
      200,
    );
    const { runs: found, unseen } = await runs();
    expect(unseen).toBe(1);
    expect(found).toHaveLength(1);
    expect(found[0]!.trigger).toEqual({
      kind: 'overfunded',
      via: 'webhook',
      categories: [{ name: 'Gym', amount: 500 }],
    });
    expect(found[0]!.outcome!.steps[0]).toMatchObject({
      categoryName: 'Gym',
      amount: -500,
      reason: { kind: 'overfunded' },
    });
    expect(pushed()).toEqual([
      {
        card: 'autoBudget',
        title: textMatching(/^Auto budget /),
        body: 'Gym became overfunded by £5.00. Tap to see what it did and why.',
        url: `/history?show=auto&run=${found[0]!.id}`,
        badge: 5,
      },
    ]);

    await webhook({ id: 'tx_gym', description: 'GYM', amount: -3000 });
    await webhook({ id: 'tx_phone', description: 'PHONE', amount: -3500 });
    expect(await runs()).toHaveProperty('runs.length', 1);
  });

  it('runs after a sync you start too, telling your devices', async () => {
    const { accountId } = await setUp();
    await spend('Gym', '-30');
    await spend('Phone', '-31');
    expect(await testApp.call.body('POST', `/accounts/${accountId}/sync`)).toHaveProperty(
      'autoBudget.freed',
      900,
    );
    expect(await runs()).toHaveProperty('runs[0].trigger', {
      kind: 'overfunded',
      via: 'sync',
      categories: [
        { name: 'Gym', amount: 500 },
        { name: 'Phone', amount: 400 },
      ],
    });
    expect(pushed()[0]?.['body']).toBe(
      '2 categories became overfunded. Tap to see what it did and why.',
    );
  });

  it('says so when income arrives in the same sync', async () => {
    await setUp();
    await testApp.call('POST', '/rules', {
      name: 'Bonus',
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'bonus' }]),
      categoryId: INCOME_CATEGORY_ID,
    });
    await spend('Gym', '-30');
    await spend('Bonus', '10');
    expect(await testApp.call.body('POST', '/bank/sync')).toHaveProperty('autoBudget.freed', 500);
    expect(await runs()).toHaveProperty('runs[0].trigger.kind', 'income');
    expect(pushed()[0]?.['body']).toMatch(
      /^BONUS came in\. Gym became overfunded by £5\.00\. Tap/i,
    );
  });

  it('leaves alone what you overfund yourself, and does nothing when switched off', async () => {
    const { accountId, gym } = await setUp();
    await testApp.call('PUT', `/budget/2026-12/categories/${gym}`, { amount: 9000 });
    expect(await runs()).toHaveProperty('runs', []);
    await testApp.call('POST', `/accounts/${accountId}/sync`);
    await webhook({ id: 'tx_gym', description: 'GYM', amount: -3000 });
    expect(await runs()).toHaveProperty('runs', []);
    expect(await assigned('2026-12')).toMatchObject({ Gym: 9000 });

    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: false });
    await webhook({ id: 'tx_phone', description: 'PHONE', amount: -3000 });
    expect(await runs()).toHaveProperty('runs', []);
    expect(pushed()).toEqual([]);
  });

  it('takes turns, so webhooks arriving at once take the money back only once', async () => {
    await setUp();
    await testApp.repository.settings.claimLock({
      key: 'autoBudgetLock',
      token: 'other',
      now: '2026-12-14T00:00:00Z',
      until: '2999-01-01T00:00:00Z',
    });
    const both = [
      webhook({ id: 'tx_gym', description: 'GYM', amount: -3000 }),
      webhook({ id: 'tx_phone', description: 'PHONE', amount: -3100 }),
    ];
    await vi.waitFor(async () => {
      const { items } = (await testApp.call.body('GET', '/transactions')) as {
        items: { payee: string }[];
      };
      expect(items.filter((item) => /^(gym|phone)$/i.test(item.payee))).toHaveLength(2);
    });
    await testApp.repository.settings.releaseLock('autoBudgetLock', 'other');
    const allResult = await Promise.all(both);
    expect(allResult.map((response) => response.status)).toEqual([200, 200]);
    const { runs: updatedRuns } = await runs();
    const freed = updatedRuns.flatMap((run) =>
      run
        .outcome!.steps.filter((step) => step.amount < 0)
        .map((step) => [step.categoryName, step.amount]),
    );
    expect(
      freed.toSorted(([first], [second]) => inTextOrder(String(first), String(second))),
    ).toEqual([
      ['Gym', -500],
      ['Phone', -400],
    ]);
  });

  it('leaves it to the run before when that took the money back, and gives up when it takes too long', async () => {
    const { gym } = await setUp();
    const { waitMs } = AUTO_BUDGET_LOCK;
    await testApp.repository.settings.claimLock({
      key: 'autoBudgetLock',
      token: 'other',
      now: '2026-12-14T00:00:00Z',
      until: '2999-01-01T00:00:00Z',
    });
    try {
      const isLockClaimed = vi.spyOn(testApp.repository.settings, 'claimLock');
      const waiting = webhook({ id: 'tx_gym', description: 'GYM', amount: -3000 });
      await vi.waitFor(() => {
        expect(isLockClaimed).toHaveBeenCalled();
      });
      await testApp.call('PUT', `/budget/2026-12/categories/${gym}`, { amount: 3000 });
      await testApp.repository.settings.releaseLock('autoBudgetLock', 'other');
      expect(await waiting).toHaveProperty('status', 200);
      expect(await runs()).toHaveProperty('runs', []);

      await testApp.repository.settings.claimLock({
        key: 'autoBudgetLock',
        token: 'other',
        now: '2026-12-14T00:00:00Z',
        until: '2999-01-01T00:00:00Z',
      });
      AUTO_BUDGET_LOCK.waitMs = 0;
      expect(await webhook({ id: 'tx_phone', description: 'PHONE', amount: -3000 })).toHaveProperty(
        'status',
        200,
      );
      const manual = await testApp.call('POST', '/budget/auto');
      expect(manual).toMatchObject({
        status: 400,
        body: { error: 'Auto budget is already running. Try again in a minute.' },
      });
      expect(await runs()).toHaveProperty('runs', []);
    } finally {
      AUTO_BUDGET_LOCK.waitMs = waitMs;
    }
  });
});
