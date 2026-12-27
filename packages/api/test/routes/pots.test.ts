import { describe, expect, it, vi } from 'vitest';
import { MonzoClient } from '#src/monzo/client.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { anyText, including, listContaining, textMatching } from '#test/support/matchers.ts';
import { ownersReport } from '#test/support/owners-report.ts';
import { monzoApp, potBalances, setUpBudget } from '#test/support/pots-fixtures.ts';

const moneyForLater = async () => {
  await linkMonzo(monzoApp);
  const { rent } = await setUpBudget();
  const night = async (at: string) => {
    monzoApp.setNow(new Date(at));
    const { response } = await monzoApp.cron('midnight');
    return ownersReport<{ pots?: { made: { amount: number }[] } }>(response);
  };
  expect(await monzoApp.cron('midnight', 'wrong')).toHaveProperty('response.status', 403);

  await monzoApp.call('PATCH', '/pots/settings', { laterPotId: 'pot_mock_later' });
  expect(await night('2027-01-01T00:00:10Z')).toEqual({ results: [] });

  monzoApp.setNow(new Date('2026-12-31T12:00:00Z'));
  await monzoApp.call('PATCH', '/pots/settings', { enabled: true });
  await monzoApp.call('POST', '/pots/sync');
  expect(await potBalances()).toMatchObject({ Bills: 50_000, Later: 30_000 });
  return { night, rent };
};

describe('pots', () => {
  it('reports pots it cannot read, and runs from the daily cron', async () => {
    expect(await monzoApp.call.body('GET', '/pots')).toMatchObject({
      settings: { accountId: null },
      accounts: [],
      pots: [],
      plan: null,
      error: null,
    });
    await linkMonzo(monzoApp);
    const warn = captureLog('warn');
    const all = await monzoApp.call.body('GET', '/pots/all');
    expect(all.hiddenPotIds).toEqual([]);
    const bills = including({ id: 'pot_mock_bills', name: 'Bills' });
    expect(all.accounts).toEqual([
      expect.objectContaining({
        accountName: anyText,
        error: null,
        pots: listContaining([bills]),
      }),
    ]);
    await monzoApp.call('PATCH', '/pots/settings', { hiddenPotIds: ['pot_mock_bills'] });
    expect(await monzoApp.call.body('GET', '/pots/all')).toHaveProperty('hiddenPotIds', [
      'pot_mock_bills',
    ]);
    expect(await monzoApp.call.body('GET', '/pots')).toHaveProperty('pots.length', 3);
    expect(warn).toEqual([]);
  });

  it('says when the bank lists no pots', async () => {
    await linkMonzo(monzoApp);
    const warn = captureLog('warn');
    const none = vi.spyOn(MonzoClient.prototype, 'pots').mockResolvedValue([]);
    expect(await monzoApp.call.body('GET', '/pots/all')).toHaveProperty('accounts[0].pots', []);
    expect(await monzoApp.call.body('GET', '/pots')).toHaveProperty('pots', []);
    expect(warn).toHaveLength(4);
    expect(warn).toContainEqual(
      expect.stringMatching(/^\[pots\] The bank returned no pots .*"name":"Monzo Current Account/),
    );
    expect(warn).toContainEqual(
      expect.stringMatching(/^\[pots\] Monzo listed no pots in use .*"listed":0,"deleted":0/),
    );
    none.mockRestore();
  });

  it('says when the pots can’t be read', async () => {
    await linkMonzo(monzoApp);
    const cron = async () =>
      ownersReport<{ pots: { error?: string } }>(
        await monzoApp.app.request('/api/cron/sync', {
          headers: { authorization: 'Bearer cron-secret' },
        }),
      );
    const { pots } = await cron();
    expect(pots).toMatchObject({ live: false, made: [] });
    const error = captureLog('error');
    await monzoApp.monzoMock.request('/mock/expire', { method: 'POST' });
    expect(await monzoApp.call.body('GET', '/pots/all')).toHaveProperty('accounts', [
      expect.objectContaining({ pots: [], error: textMatching(/re-approve/) }),
    ]);
    const unread = textMatching(/^\[pots\] Couldn’t read the pots .*re-approve/);
    expect(error.splice(0)).toContainEqual(unread);
    const status = await monzoApp.call.body('GET', '/pots');
    expect(status.plan).toBeNull();
    expect(status.error).toMatch(/re-approve/);
    expect(error.splice(0)).toContainEqual(unread);
    expect(await cron()).toHaveProperty('pots.error', expect.stringMatching(/re-approve/));
  });

  it('moves a new month’s money at midnight in London, summer and winter, or that many days early', async () => {
    const { night } = await moneyForLater();
    expect(await night('2026-12-31T23:00:10Z')).toEqual({ results: [] });
    const { pots } = await night('2027-01-01T00:00:10Z');
    expect(pots?.made.length).toBeGreaterThan(0);
    expect(await potBalances()).toMatchObject({ Bills: 80_000, Later: 0 });
    expect(await night('2027-01-02T00:00:10Z')).toEqual({ results: [] });
  });

  it('follows summer time', async () => {
    const { night, rent } = await moneyForLater();
    await night('2027-01-01T00:00:10Z');
    await monzoApp.call('PUT', `/budget/2027-07/categories/${rent.id}`, { amount: 1000 });
    monzoApp.setNow(new Date('2027-06-30T12:00:00Z'));
    await monzoApp.call('POST', '/pots/sync');
    expect(await potBalances()).toMatchObject({ Bills: 80_000, Later: 1000 });
    const { pots: updatedPots } = await night('2027-06-30T23:00:10Z');
    expect(updatedPots?.made).toHaveLength(2);
    expect(await potBalances()).toMatchObject({ Bills: 81_000, Later: 0 });
    expect(await night('2027-07-01T00:00:10Z')).toEqual({ results: [] });
  });

  it('moves the money early when asked to', async () => {
    const { night, rent } = await moneyForLater();
    await night('2027-01-01T00:00:10Z');
    await monzoApp.call('PUT', `/budget/2027-08/categories/${rent.id}`, { amount: 2000 });
    await monzoApp.call('PATCH', '/pots/settings', { rolloverDays: 2 });
    expect(await night('2027-07-28T23:00:10Z')).toEqual({ results: [] });
    const { pots: laterPots } = await night('2027-07-29T23:00:10Z');
    expect(laterPots).toBeDefined();
    expect(await potBalances()).toMatchObject({ Bills: 82_000, Later: 0 });
    expect(await night('2027-07-31T23:00:10Z')).toEqual({ results: [] });
  });

  it('keeps an account chosen for pots, and falls back when it goes', async () => {
    const accountId = await linkMonzo(monzoApp);
    await monzoApp.call('PATCH', '/pots/settings', { accountId: 'gone' });
    expect(await monzoApp.call.body('GET', '/pots')).toHaveProperty(
      'settings.accountId',
      accountId,
    );
    await monzoApp.call('PATCH', '/pots/settings', { accountId });
    expect(await monzoApp.call.body('GET', '/pots')).toHaveProperty(
      'settings.accountId',
      accountId,
    );
  });

  it('refuses pots for an account without them, and passes on what the bank refuses', async () => {
    const accountId = await linkMonzo(monzoApp);
    const manual = await monzoApp.call.body('POST', '/accounts', {
      name: 'Cash',
      type: 'cash',
      balance: 0,
    });
    await expect(monzoApp.bank.pots(manual.id)).rejects.toThrow(
      'That account has no pots the app can use.',
    );
    await expect(
      monzoApp.bank.movePot({ accountId, potId: 'pot_missing', amount: 100, dedupeId: 'a' }),
    ).rejects.toBeInstanceOf(MonzoError);
    await expect(
      monzoApp.bank.movePot({ accountId, potId: 'pot_mock_bills', amount: -100, dedupeId: 'b' }),
    ).rejects.toThrow(/Insufficient funds/);
    await monzoApp.bank.movePot({ accountId, potId: 'pot_mock_bills', amount: 100, dedupeId: 'c' });
    await monzoApp.bank.movePot({ accountId, potId: 'pot_mock_bills', amount: 100, dedupeId: 'c' });
    expect(await potBalances()).toHaveProperty('Bills', 100);
  });
});
