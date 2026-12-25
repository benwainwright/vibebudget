import { conditionsToQuery, type Condition } from '@budget/core';
import { sendNotification } from 'web-push';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vapidKeys, Warnings, webPushSender } from '../src/warnings/index.ts';
import { createTestApp, NOW, ownersReport } from './helpers.ts';

/** A query from the conditions rules and schedules had before the query language. */
const q = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

vi.mock('web-push', () => ({ sendNotification: vi.fn() }));

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let m: TestApp;
let logs: string[];

beforeEach(async () => {
  m = await createTestApp({ cronSecret: 'cron' });
  logs = [];
  vi.spyOn(console, 'info').mockImplementation((line: string) => void logs.push(line));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await m.close();
});

const phone = { endpoint: 'https://push.example/phone', keys: { p256dh: 'key', auth: 'auth' } };
const laptop = { endpoint: 'https://push.example/laptop', keys: { p256dh: 'key', auth: 'auth' } };

/** Runs the background sync, as Vercel Cron does, from the app's public address. */
async function sync(): Promise<string[]> {
  const response = await m.app.request('http://budget.test/api/cron/sync', {
    headers: { authorization: 'Bearer cron', 'x-forwarded-proto': 'https' },
  });
  return (await ownersReport<{ warned: string[] }>(response)).warned;
}

async function seed() {
  const group = (await m.call('POST', '/groups', { name: 'Spending' })).body;
  const category = async (name: string) => (await m.call('POST', '/categories', { groupId: group.id, name })).body.id as string;
  const account = (await m.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
  const spend = (categoryId: string, amount: number) =>
    m.call('POST', '/transactions', { accountId: account.id, date: '2026-12-10', payee: 'Shop', amount, categoryId });
  return { category, spend, account };
}

describe('push subscriptions', () => {
  it('gives out the app’s key, and keeps one subscription per device', async () => {
    const { publicKey } = (await m.call('GET', '/push/key')).body;
    expect(publicKey).toBe(vapidKeys('auth-secret').publicKey);
    expect(Buffer.from(publicKey, 'base64url')).toHaveLength(65);
    expect(vapidKeys('auth-secret')).toEqual(vapidKeys('auth-secret'));
    expect(vapidKeys('other').publicKey).not.toBe(publicKey);

    expect((await m.call('POST', '/push/subscriptions', { ...phone, endpoint: 'http://push.example/x' })).status).toBe(400);
    expect((await m.call('POST', '/push/subscriptions', phone)).status).toBe(201);
    await m.call('POST', '/push/subscriptions', { ...phone, keys: { p256dh: 'new', auth: 'new' } });
    await m.call('POST', '/push/subscriptions', laptop);
    expect(await m.repository.settings.getSetting('pushSubscriptions')).toEqual([
      { ...phone, keys: { p256dh: 'new', auth: 'new' } },
      laptop,
    ]);
    expect((await m.call('DELETE', '/push/subscriptions', { endpoint: phone.endpoint })).status).toBe(200);
    expect(await m.repository.settings.getSetting('pushSubscriptions')).toEqual([laptop]);
  });
});

describe('warnings that turn red', () => {
  it('notifies each device once for each card, when a sync turns it red', async () => {
    const { category, spend } = await seed();
    await m.call('POST', '/push/subscriptions', phone);
    await m.call('POST', '/push/subscriptions', laptop);
    const food = await category('Food');

    // The first sync only notes how things are.
    await spend(food, -1000);
    expect(await sync()).toEqual([]);
    expect(m.pushes).toEqual([]);

    // Nothing new: nothing sent.
    expect(await sync()).toEqual([]);

    // Another category overspends, and money runs out today; the old one isn't news.
    const fun = await category('Fun');
    const rent = await category('Rent');
    await m.call('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      categoryId: rent,
      query: q([{ type: 'text', field: 'payee', operator: 'contains', value: 'landlord' }]),
      amount: -50000,
      anchorDate: '2026-12-20',
    });
    await spend(fun, -250);
    // Hiding a category doesn't stop its overspending counting.
    const games = await category('Games');
    await m.call('PATCH', `/categories/${games}`, { hidden: true });
    await spend(games, -100);
    expect(await sync()).toEqual(['overspent', 'bills']);
    expect(m.pushes.map((push) => [push.endpoint, push.payload.card])).toEqual([
      [phone.endpoint, 'overspent'],
      [laptop.endpoint, 'overspent'],
      [phone.endpoint, 'bills'],
      [laptop.endpoint, 'bills'],
    ]);
    expect(m.pushes[0]).toEqual({
      endpoint: phone.endpoint,
      origin: 'https://budget.test',
      payload: {
        card: 'overspent',
        title: '3 categories are overspent',
        body: 'Food by £10.00, Fun by £2.50 and Games by £1.00. Tap to cover it.',
        url: '/',
      },
    });
    expect(m.pushes[2]?.payload).toMatchObject({ title: 'A bill might bounce', body: 'Rent is £500.00 short. Tap to fund it.' });
    expect(logs).toContain('[push] Warning turned red {"card":"overspent","devices":2}');
  });

  it('says when money is forecast to run out, and when one category overspends', async () => {
    const { category, spend } = await seed();
    const food = await category('Food');
    await m.call('POST', '/push/subscriptions', phone);
    expect(await sync()).toEqual([]);
    // Spent from an account with nothing in it: overspent, and below zero from today.
    await spend(food, -1000);
    expect(await sync()).toEqual(['overspent', 'forecast']);
    expect(m.pushes.map((push) => push.payload)).toEqual([
      { card: 'overspent', title: 'Food is overspent', body: 'Food by £10.00. Tap to cover it.', url: '/' },
      {
        card: 'forecast',
        title: 'Money is forecast to run out',
        body: 'Your money drops below zero on 14 Dec. Tap to see the forecast.',
        url: '/',
      },
    ]);
  });

  it('says when bills are forecast to need money set aside for a longer target', async () => {
    const { account, category } = await seed();
    await m.call('POST', '/push/subscriptions', phone);
    await m.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-01',
      payee: 'Pay',
      amount: 100000,
      categoryId: 'income',
    });
    const fun = await category('Fun');
    // Due after the year the forecast looks at.
    const target = { amount: 100000, kind: 'custom', mode: 'add', dueDate: '2028-03-01', repeat: false, every: 1, unit: 'month' };
    await m.call('PUT', `/budget/2026-12/categories/${fun}/target`, target);
    await m.call('PUT', `/budget/2026-12/categories/${fun}`, { amount: 90000 });
    await sync();
    m.pushes.length = 0;
    // £300 to pay, with £100 of the £1,000 not set aside.
    await m.call('POST', '/recurring', {
      name: 'Tax',
      frequency: 'yearly',
      categoryId: null,
      query: q([{ type: 'text', field: 'payee', operator: 'contains', value: 'hmrc' }]),
      amount: -30000,
      anchorDate: '2027-01-20',
    });
    expect(await sync()).toEqual(['forecast']);
    expect(m.pushes[0]?.payload).toMatchObject({
      title: 'Bills are forecast to need money you set aside',
      body: 'You’d be using money set aside for longer targets from 20 Jan. Tap to see the forecast.',
    });
    // Due sooner, there isn't enough left for it: news, though the bill still needs what's set aside first.
    m.pushes.length = 0;
    await m.call('PUT', `/budget/2026-12/categories/${fun}/target`, { ...target, dueDate: '2027-12-01' });
    expect(await sync()).toEqual(['forecast']);
    expect(m.pushes[0]?.payload).toMatchObject({
      title: 'Money is forecast to run out',
      body: 'You’d be using money set aside for longer targets from 20 Jan. Your money drops below zero on 1 Dec. Tap to see the forecast.',
    });
  });

  it('forgets a device the push service has dropped, and carries on past other failures', async () => {
    const { category, spend } = await seed();
    await m.call('POST', '/push/subscriptions', phone);
    await m.call('POST', '/push/subscriptions', laptop);
    expect(await sync()).toEqual([]);
    await spend(await category('Food'), -1000);
    m.pushFailures.push(Object.assign(new Error('Gone'), { statusCode: 410 }), new Error('Timed out'));
    expect(await sync()).toEqual(['overspent', 'forecast']);
    expect(await m.repository.settings.getSetting('pushSubscriptions')).toEqual([laptop]);
    expect(logs).toContain('[push] Couldn’t send a notification {"card":"overspent","error":"Timed out"}');
    // The forecast still went to the laptop.
    expect(m.pushes.map((push) => [push.endpoint, push.payload.card])).toEqual([[laptop.endpoint, 'forecast']]);
  });

  it('says when a sync brings in transactions no rule could categorise, pending ones too', async () => {
    const { account } = await seed();
    await m.call('POST', '/push/subscriptions', phone);
    expect(await sync()).toEqual([]);
    // Money coming in, so nothing else turns red.
    const income = (payee: string) => m.call('POST', '/transactions', { accountId: account.id, date: '2026-12-10', payee, amount: 1000 });
    await income('Mystery');
    expect(await sync()).toEqual(['uncategorised']);
    expect(m.pushes.at(-1)?.payload).toEqual({
      card: 'uncategorised',
      title: '1 transaction needs a category',
      body: 'No rule matched them. Tap to categorise them.',
      url: '/',
    });
    // Still the same one: no news.
    expect(await sync()).toEqual([]);
    await m.repository.pending.replacePending(account.id, [
      { importId: 'card-1', date: '2026-12-13', amount: 500, payee: 'Refund', memo: '' },
    ]);
    expect(await sync()).toEqual(['uncategorised']);
    expect(m.pushes.at(-1)?.payload.title).toBe('2 transactions need a category');
  });

  it('sends news once when several checks run together, as Monzo’s webhooks do', async () => {
    const { category, spend } = await seed();
    await m.call('POST', '/push/subscriptions', phone);
    await sync();
    await spend(await category('Food'), -1000);
    await Promise.all([sync(), sync(), sync()]);
    expect(m.pushes.filter((push) => push.payload.card === 'overspent')).toHaveLength(1);
  });

  it('leaves it to a check that’s still going after half a minute', async () => {
    vi.spyOn(m.repository.settings, 'claimLock').mockResolvedValue(false);
    vi.spyOn(Date, 'now').mockReturnValueOnce(0).mockReturnValue(30_000);
    const warnings = new Warnings(m.repository, () => NOW, vi.fn());
    expect(await warnings.check('https://budget.test')).toEqual([]);
  });

  it('treats a card it hasn’t noted before as green', async () => {
    const { category, spend } = await seed();
    await spend(await category('Food'), -1000);
    await m.repository.settings.setSetting('warningState', {});
    expect(await sync()).toEqual(['overspent', 'forecast']);
  });

  it('never stops a sync when the warnings can’t be worked out', async () => {
    vi.spyOn(m.repository.accounts, 'listAccounts').mockRejectedValueOnce(new Error('Database down'));
    expect(await sync()).toEqual([]);
    expect(logs).toContain('[push] Couldn’t check the warnings {"error":"Database down"}');
  });
});

describe('sending with the Web Push protocol', () => {
  it('signs with the app’s keys, naming the app’s https address or else a placeholder', async () => {
    const send = vi.mocked(sendNotification);
    const sender = webPushSender('auth-secret');
    await sender(phone, 'hello', 'https://budget.test');
    await sender(phone, 'hello', 'http://localhost:5173');
    const { publicKey, privateKey } = vapidKeys('auth-secret');
    expect(send.mock.calls.map((call) => call[2]?.vapidDetails)).toEqual([
      { subject: 'https://budget.test', publicKey, privateKey },
      { subject: 'mailto:budget@example.com', publicKey, privateKey },
    ]);
    expect(send).toHaveBeenCalledWith(phone, 'hello', expect.objectContaining({ TTL: 86400 }));
  });
});
