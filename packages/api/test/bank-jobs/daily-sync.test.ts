import { INCOME_CATEGORY_ID } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PotSync } from '#src/pot-sync/pot-sync.ts';
import { ownersReport } from '#test/support/owners-report.ts';
import { cron, link, monzoApp, send, SITE } from '#test/support/webhooks-fixtures.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const report = async () => ownersReport(await cron(SITE));

const paid = (data: Record<string, unknown>) =>
  send({
    type: 'transaction.created',
    data: {
      account_id: 'acc_mock_monzo',
      id: 'tx_new',
      amount: -500,
      created: '2026-12-14T09:00:00Z',
      settled: '2026-12-14T09:00:00Z',
      description: 'SHOP',
      ...data,
    },
  });

const payDay = async () => {
  await monzoApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
  await monzoApp.call('POST', '/rules', {
    name: 'Pay',
    query: 'payee = "ACME Payroll"',
    categoryId: INCOME_CATEGORY_ID,
  });
  await monzoApp.monzoMock.request('/mock/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ amount: '100.00', name: 'ACME Payroll', date: '2026-12-14' }),
  });
};

describe('the daily sync', () => {
  it('looks back in full, then moves money between pots without reading them again', async () => {
    const accountId = await link();
    const syncAll = vi.spyOn(monzoApp.bank, 'syncAll');
    const run = vi.spyOn(PotSync.prototype, 'run');
    const answer = await report();
    expect(answer).toMatchObject({
      results: [{ accountId, imported: 0 }],
      pots: { live: false, made: [] },
    });
    expect(answer).not.toHaveProperty('autoBudget');
    expect(syncAll).toHaveBeenCalledWith({ full: true });
    expect(run).toHaveBeenCalledWith({ justSynced: true });
  });

  it('says why the pots couldn’t be sorted out', async () => {
    await link();
    vi.spyOn(PotSync.prototype, 'run').mockRejectedValue(new Error('offline'));
    expect(await report()).toHaveProperty('pots', { error: 'offline' });
  });

  it('answers with what auto budget did when money came in', async () => {
    await link();
    await payDay();
    const { autoBudget, pots } = await report();
    expect(autoBudget).toMatchObject({ pots });
  });
});

describe('syncing an account by hand', () => {
  it('answers with what auto budget did only when it did something', async () => {
    const accountId = await link();
    const sync = async () => monzoApp.call.body('POST', `/accounts/${accountId}/sync`);
    expect(await sync()).not.toHaveProperty('autoBudget');
    await payDay();
    expect(await sync()).toMatchObject({
      accountId,
      imported: 1,
      autoBudget: { pots: { made: [] } },
    });
  });
});

describe('news of a payment', () => {
  it('repays money going out from its pot, but not money coming in', async () => {
    await link();
    const repay = vi.spyOn(PotSync.prototype, 'repay');
    await paid({ id: 'tx_in', amount: 500 });
    expect(repay).not.toHaveBeenCalled();
    await paid({ id: 'tx_out' });
    expect(repay).toHaveBeenCalledOnce();
  });

  it('is ignored when it’s about something else, even with an account', async () => {
    await link();
    const response = await send({
      type: 'account.updated',
      data: { account_id: 'acc_mock_monzo', id: 'tx_x', amount: -1 },
    });
    expect(await response.json()).toMatchObject({ ignored: true });
    const missing = await send({ type: 'transaction.created' });
    expect(await missing.json()).toMatchObject({ ignored: true });
  });
});
