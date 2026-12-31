import { beforeEach, describe, expect, it } from 'bun:test';
import { cron, link, monzoApp, send, SITE } from '#test/support/webhooks-fixtures.ts';

const pay = async (name: string): Promise<Record<string, unknown>> => {
  const response = await monzoApp.monzoMock.request('/mock/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, amount: '-6.50', pending: true }),
  });
  return ((await response.json()) as { transaction: Record<string, unknown> }).transaction;
};

const hear = (data: Record<string, unknown>) => send({ type: 'transaction.created', data });

const categoriesOf = async (payment: Record<string, unknown>) => {
  const waiting = await monzoApp.repository.pending.listPending();
  const known = waiting.filter((row) => row.importId === payment['id']);
  const rows = await Promise.all(known.map(({ id }) => monzoApp.repository.transactions.getTransaction(id)));
  return rows.map((row) => row.categoryId);
};

const titles = () => monzoApp.pushes.filter((push) => push.payload['card'] === 'uncategorised').map((push) => push.payload['title']);

const scheduleCloud = async (): Promise<string> => {
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Home' });
  const cloud = await monzoApp.call.body('POST', '/categories', {
    groupId: group.id,
    name: 'Cloud',
  });
  await monzoApp.call('POST', '/recurring', {
    name: 'Home Assistant',
    frequency: 'monthly',
    categoryId: cloud.id,
    query: 'payee = "Nabu Casa"',
    amount: -650,
    anchorDate: '2026-12-14',
  });
  return cloud.id;
};

const settleKnownPayments = async () => {
  await cron(SITE);
  monzoApp.pushes.length = 0;
};

describe('notifications about payments that need a category', () => {
  beforeEach(async () => {
    await link();
    await monzoApp.call('POST', '/push/subscriptions', {
      endpoint: 'https://push.example/phone',
      keys: { p256dh: 'key', auth: 'auth' },
    });
  });

  it('says nothing of a payment a schedule matches once Monzo sends the shop’s name', async () => {
    const cloud = await scheduleCloud();
    await settleKnownPayments();
    const payment = await pay('Nabu Casa');

    await hear({ ...payment, description: 'NABU CASA INC', merchant: null });
    expect(await categoriesOf(payment)).toEqual([null]);
    expect(titles()).toEqual([]);

    await hear(payment);
    expect(await categoriesOf(payment)).toEqual([cloud]);
    await cron(SITE);
    expect(titles()).toEqual([]);
  });

  it('waits for the next sync to tell of one that nothing matches, and tells once', async () => {
    await settleKnownPayments();
    const payment = await pay('Mystery');

    await hear(payment);
    expect(titles()).toEqual([]);

    await cron(SITE);
    expect(titles()).toHaveLength(1);
    await hear(payment);
    await cron(SITE);
    expect(titles()).toHaveLength(1);
  });

  it('tells at once of a settled payment that nothing matches', async () => {
    await settleKnownPayments();
    const payment = await pay('Mystery');

    await hear({ ...payment, settled: payment['created'] });
    expect(titles()).toHaveLength(1);
  });
});
