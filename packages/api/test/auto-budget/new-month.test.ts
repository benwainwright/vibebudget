import { describe, expect, it, vi } from 'vitest';
import { PotSync } from '#src/pot-sync/pot-sync.ts';
import { assigned, runs, testApp } from '#test/support/autobudget-fixtures.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { ownersReport } from '#test/support/owners-report.ts';

interface Report {
  results: unknown[];
  autoBudget?: { assigned: number; freed: number };
}

const runJobAt = async (job: 'midnight' | 'sync', at: string) => {
  testApp.setNow(new Date(at));
  const response = await testApp.app.request(`/api/cron/${job}`, {
    headers: { authorization: 'Bearer cron-secret' },
  });
  return ownersReport<Report>(response);
};

const pushed = () =>
  testApp.pushes.map((push) => push.payload).filter((payload) => payload['card'] === 'autoBudget');

async function setUpLeftovers() {
  await linkMonzo(testApp);
  const { id: groupId } = await testApp.call.body('POST', '/groups', { name: 'Fun' });
  const [food, hobbies] = [
    await testApp.call.body('POST', '/categories', { groupId, name: 'Food' }),
    await testApp.call.body('POST', '/categories', { groupId, name: 'Hobbies' }),
  ];
  for (const { id } of [food, hobbies]) {
    await testApp.call('PUT', `/budget/2027-01/categories/${id}/target`, { amount: 3000 });
  }
  await testApp.call('POST', '/budget/auto');
  const { readyToAssign } = await testApp.call.body('GET', '/budget/2027-01');
  await testApp.call('PUT', `/budget/2026-12/categories/${food.id}`, { amount: readyToAssign });
  await testApp.call('PUT', `/budget/2027-01/categories/${food.id}`, { amount: 0 });
  await testApp.call('PUT', `/budget/2027-01/categories/${hobbies.id}`, { amount: 0 });
  await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
  await testApp.call('POST', '/push/subscriptions', {
    endpoint: 'https://push.example/phone',
    keys: { p256dh: 'key', auth: 'auth' },
  });
}

const runCount = async () => {
  const { runs: found } = await runs();
  return found.length;
};

describe('auto budget when a month starts', () => {
  it('shares out what’s left over at midnight in London, once, and tells your devices', async () => {
    await setUpLeftovers();
    const before = await runCount();
    expect(await runJobAt('midnight', '2026-12-31T23:00:10Z')).toEqual({ results: [] });

    const { autoBudget } = await runJobAt('midnight', '2027-01-01T00:00:10Z');
    expect(autoBudget?.freed).toBeGreaterThan(0);
    expect(await assigned('2027-01')).toMatchObject({ Hobbies: 3000 });
    const { runs: found } = await runs();
    expect(found).toHaveLength(before + 1);
    expect(found[0]?.trigger).toEqual({ kind: 'month', month: '2027-01' });
    expect(pushed()).toMatchObject([
      { body: 'A new month has started. Tap to see what it did and why.' },
    ]);

    expect(await runJobAt('midnight', '2027-01-01T00:00:40Z')).toEqual({ results: [] });
    expect(await runJobAt('sync', '2027-01-01T18:00:00Z')).not.toHaveProperty('autoBudget');
    expect(await runCount()).toBe(before + 1);
  });

  it('runs even if auto budget never has before', async () => {
    await linkMonzo(testApp);
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    expect(await runJobAt('midnight', '2027-01-01T00:00:10Z')).toHaveProperty('autoBudget');
    expect(await runCount()).toBe(1);
  });

  it('follows summer time', async () => {
    await setUpLeftovers();
    expect(await runJobAt('midnight', '2027-06-30T23:00:10Z')).toHaveProperty('autoBudget');
    expect(await runJobAt('midnight', '2027-07-01T00:00:10Z')).toEqual({ results: [] });
  });

  it('is made up for by the daily sync on the 1st, but not later', async () => {
    await setUpLeftovers();
    expect(await runJobAt('sync', '2027-01-01T18:00:00Z')).toHaveProperty('autoBudget');
    expect(await runJobAt('sync', '2027-02-02T18:00:00Z')).not.toHaveProperty('autoBudget');
  });

  it('tries again after a run that failed', async () => {
    await setUpLeftovers();
    const assign = vi
      .spyOn(testApp.repository.assignments, 'assign')
      .mockRejectedValueOnce(new Error('offline'));
    await runJobAt('midnight', '2027-01-01T00:00:10Z');
    assign.mockRestore();
    expect(await runs()).toHaveProperty('runs[0].status', 'failed');
    expect(await runJobAt('sync', '2027-01-01T18:00:00Z')).toHaveProperty('autoBudget');
  });

  it('sends nothing when there was nothing to share out', async () => {
    await setUpLeftovers();
    await runJobAt('midnight', '2027-01-01T00:00:10Z');
    const told = pushed().length;
    expect(await runJobAt('midnight', '2027-02-01T00:00:10Z')).toHaveProperty('autoBudget');
    expect(pushed()).toHaveLength(told);
  });

  it('shares money out before it moves any between pots', async () => {
    await setUpLeftovers();
    const budgetedByThen: unknown[] = [];
    const run = vi.spyOn(PotSync.prototype, 'run').mockImplementation(async () => {
      budgetedByThen.push(await assigned('2027-01'));
      return { live: false, plan: null, made: [] };
    });
    await runJobAt('midnight', '2027-01-01T00:00:10Z');
    run.mockRestore();
    expect(budgetedByThen).toMatchObject([{ Hobbies: 3000 }]);
  });

  it('leaves the budget alone when it’s switched off', async () => {
    await setUpLeftovers();
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: false });
    expect(await runJobAt('midnight', '2027-01-01T00:00:10Z')).toEqual({ results: [] });
    expect(await runJobAt('sync', '2027-01-01T18:00:00Z')).not.toHaveProperty('autoBudget');
  });
});
