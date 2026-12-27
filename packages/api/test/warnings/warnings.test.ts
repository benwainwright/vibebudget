import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendNotification } from 'web-push';
import { vapidKeys, webPushSender } from '#src/warnings/push-sender.ts';
import { Warnings } from '#src/warnings/warnings.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { NOW } from '#test/support/now.ts';
import { ownersReport } from '#test/support/owners-report.ts';
import { perTest } from '#test/support/per-test.ts';
import { queryOf } from '#test/support/query-of.ts';
import { createTestApp } from '#test/support/test-app.ts';

vi.mock('web-push', () => ({ sendNotification: vi.fn() }));

const monzoApp = perTest(() => createTestApp({ cronSecret: 'cron' }));

const seeded = perTest(() => {
  const logs = captureLog();
  return { logs };
});

afterEach(() => {
  vi.restoreAllMocks();
});

const phone = { endpoint: 'https://push.example/phone', keys: { p256dh: 'key', auth: 'auth' } };
const laptop = { endpoint: 'https://push.example/laptop', keys: { p256dh: 'key', auth: 'auth' } };

async function sync(): Promise<string[]> {
  const response = await monzoApp.app.request('http://budget.test/api/cron/sync', {
    headers: { authorization: 'Bearer cron', 'x-forwarded-proto': 'https' },
  });
  const { warned } = await ownersReport<{ warned: string[] }>(response);
  return warned;
}

async function seed() {
  const group = await monzoApp.call.body('POST', '/groups', { name: 'Spending' });
  const category = async (name: string) => {
    const category = await monzoApp.call.body('POST', '/categories', { groupId: group.id, name });
    return category.id;
  };
  const account = await monzoApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
  const spend = (categoryId: string, amount: number) =>
    monzoApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-10',
      payee: 'Shop',
      amount,
      categoryId,
    });
  return { category, spend, account };
}

describe('push subscriptions', () => {
  it('gives out the app’s key, and keeps one subscription per device', async () => {
    const { publicKey } = await monzoApp.call.body('GET', '/push/key');
    expect(publicKey).toBe(vapidKeys('auth-secret').publicKey);
    expect(Buffer.from(publicKey, 'base64url')).toHaveLength(65);
    expect(vapidKeys('auth-secret')).toEqual(vapidKeys('auth-secret'));
    expect(vapidKeys('other').publicKey).not.toBe(publicKey);

    expect(
      await monzoApp.call.status('POST', '/push/subscriptions', {
        ...phone,
        endpoint: 'http://push.example/x',
      }),
    ).toBe(400);
    expect(await monzoApp.call.status('POST', '/push/subscriptions', phone)).toBe(201);
    await monzoApp.call('POST', '/push/subscriptions', {
      ...phone,
      keys: { p256dh: 'new', auth: 'new' },
    });
    await monzoApp.call('POST', '/push/subscriptions', laptop);
    expect(await monzoApp.repository.settings.getSetting('pushSubscriptions')).toEqual([
      { ...phone, keys: { p256dh: 'new', auth: 'new' } },
      laptop,
    ]);
    expect(
      await monzoApp.call.status('DELETE', '/push/subscriptions', { endpoint: phone.endpoint }),
    ).toBe(200);
    expect(await monzoApp.repository.settings.getSetting('pushSubscriptions')).toEqual([laptop]);
  });
});

describe('warnings that turn red', () => {
  it('notifies each device once for each card, when a sync turns it red', async () => {
    const { category, spend } = await seed();
    await monzoApp.call('POST', '/push/subscriptions', phone);
    await monzoApp.call('POST', '/push/subscriptions', laptop);
    const food = await category('Food');

    await spend(food, -1000);
    expect(await sync()).toEqual([]);
    expect(monzoApp.pushes).toEqual([]);

    expect(await sync()).toEqual([]);

    const fun = await category('Fun');
    const rent = await category('Rent');
    await monzoApp.call('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      categoryId: rent,
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'landlord' }]),
      amount: -50_000,
      anchorDate: '2026-12-20',
    });
    await spend(fun, -250);
    const games = await category('Games');
    await monzoApp.call('PATCH', `/categories/${games}`, { hidden: true });
    await spend(games, -100);
    expect(await sync()).toEqual(['overspent', 'bills']);
    expect(monzoApp.pushes.map((push) => [push.endpoint, push.payload['card']])).toEqual([
      [phone.endpoint, 'overspent'],
      [laptop.endpoint, 'overspent'],
      [phone.endpoint, 'bills'],
      [laptop.endpoint, 'bills'],
    ]);
    expect(monzoApp.pushes[0]).toEqual({
      endpoint: phone.endpoint,
      origin: 'https://budget.test',
      payload: {
        card: 'overspent',
        title: '3 categories are overspent',
        body: 'Food by £10.00, Fun by £2.50 and Games by £1.00. Tap to cover it.',
        url: '/',
        badge: 5,
      },
    });
    expect(monzoApp.pushes[2]?.payload).toMatchObject({
      title: 'A bill might bounce',
      body: 'Rent is £500.00 short. Tap to fund it.',
    });
    expect(seeded.logs).toContain('[push] Warning turned red {"card":"overspent","devices":2}');
  });

  it('says when money is forecast to run out, and when one category overspends', async () => {
    const { category, spend } = await seed();
    const food = await category('Food');
    await monzoApp.call('POST', '/push/subscriptions', phone);
    expect(await sync()).toEqual([]);
    await spend(food, -1000);
    expect(await sync()).toEqual(['overspent', 'forecast']);
    expect(monzoApp.pushes.map((push) => push.payload)).toEqual([
      {
        card: 'overspent',
        title: 'Food is overspent',
        body: 'Food by £10.00. Tap to cover it.',
        url: '/',
        badge: 2,
      },
      {
        card: 'forecast',
        title: 'Money is forecast to run out',
        body: 'Your money drops below zero on 14 Dec. Tap to see the forecast.',
        url: '/',
        badge: 2,
      },
    ]);
  });

  it('says when bills are forecast to need money set aside for a longer target', async () => {
    const { account, category } = await seed();
    await monzoApp.call('POST', '/push/subscriptions', phone);
    await monzoApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-01',
      payee: 'Pay',
      amount: 100_000,
      categoryId: 'income',
    });
    const fun = await category('Fun');
    const target = {
      amount: 100_000,
      kind: 'custom',
      mode: 'add',
      dueDate: '2028-03-01',
      repeat: false,
      every: 1,
      unit: 'month',
    };
    await monzoApp.call('PUT', `/budget/2026-12/categories/${fun}/target`, target);
    await monzoApp.call('PUT', `/budget/2026-12/categories/${fun}`, { amount: 90_000 });
    await sync();
    monzoApp.pushes.length = 0;
    await monzoApp.call('POST', '/recurring', {
      name: 'Tax',
      frequency: 'yearly',
      categoryId: null,
      query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'hmrc' }]),
      amount: -30_000,
      anchorDate: '2027-01-20',
    });
    expect(await sync()).toEqual(['forecast']);
    expect(monzoApp.pushes[0]?.payload).toMatchObject({
      title: 'Bills are forecast to need money you set aside',
      body: 'You’d be using money set aside for longer targets from 20 Jan. Tap to see the forecast.',
    });
    monzoApp.pushes.length = 0;
    await monzoApp.call('PUT', `/budget/2026-12/categories/${fun}/target`, {
      ...target,
      dueDate: '2027-12-01',
    });
    expect(await sync()).toEqual(['forecast']);
    expect(monzoApp.pushes[0]?.payload).toMatchObject({
      title: 'Money is forecast to run out',
      body: 'You’d be using money set aside for longer targets from 20 Jan. Your money drops below zero on 1 Dec. Tap to see the forecast.',
    });
  });

  it('forgets a device the push service doesn’t know', async () => {
    const { category, spend } = await seed();
    await monzoApp.call('POST', '/push/subscriptions', phone);
    expect(await sync()).toEqual([]);
    await spend(await category('Food'), -1000);
    monzoApp.pushFailures.push(Object.assign(new Error('Not found'), { statusCode: 404 }));
    await sync();
    expect(await monzoApp.repository.settings.getSetting('pushSubscriptions')).toEqual([]);
  });

  it('forgets a device the push service has dropped, and carries on past other failures', async () => {
    const { category, spend } = await seed();
    await monzoApp.call('POST', '/push/subscriptions', phone);
    await monzoApp.call('POST', '/push/subscriptions', laptop);
    expect(await sync()).toEqual([]);
    await spend(await category('Food'), -1000);
    monzoApp.pushFailures.push(
      Object.assign(new Error('Gone'), { statusCode: 410 }),
      new Error('Timed out'),
    );
    expect(await sync()).toEqual(['overspent', 'forecast']);
    expect(await monzoApp.repository.settings.getSetting('pushSubscriptions')).toEqual([laptop]);
    expect(seeded.logs).toContain(
      '[push] Couldn’t send a notification {"card":"overspent","error":"Timed out"}',
    );
    expect(monzoApp.pushes.map((push) => [push.endpoint, push.payload['card']])).toEqual([
      [laptop.endpoint, 'forecast'],
    ]);
  });

  it('says when a sync brings in transactions no rule could categorise, pending ones too', async () => {
    const { account } = await seed();
    await monzoApp.call('POST', '/push/subscriptions', phone);
    expect(await sync()).toEqual([]);
    const income = (payee: string) =>
      monzoApp.call('POST', '/transactions', {
        accountId: account.id,
        date: '2026-12-10',
        payee,
        amount: 1000,
      });
    await income('Mystery');
    expect(await sync()).toEqual(['uncategorised']);
    expect(monzoApp.pushes.at(-1)?.payload).toEqual({
      card: 'uncategorised',
      title: '1 transaction needs a category',
      body: 'No rule matched them. Tap to categorise them.',
      url: '/',
      badge: 1,
    });
    expect(await sync()).toEqual([]);
    await monzoApp.repository.pending.replacePending(account.id, [
      { importId: 'card-1', date: '2026-12-13', amount: 500, payee: 'Refund', memo: '' },
    ]);
    expect(await sync()).toEqual(['uncategorised']);
    expect(monzoApp.pushes.at(-1)?.payload['title']).toBe('2 transactions need a category');
  });

  it('sends news once when several checks run together, as Monzo’s webhooks do', async () => {
    const { category, spend } = await seed();
    await monzoApp.call('POST', '/push/subscriptions', phone);
    await sync();
    await spend(await category('Food'), -1000);
    await Promise.all([sync(), sync(), sync()]);
    expect(monzoApp.pushes.filter((push) => push.payload['card'] === 'overspent')).toHaveLength(1);
  });

  it('leaves it to a check that’s still going after half a minute', async () => {
    vi.spyOn(monzoApp.repository.settings, 'claimLock').mockResolvedValue(false);
    vi.spyOn(Date, 'now').mockReturnValueOnce(0).mockReturnValue(30_000);
    const warnings = new Warnings({
      repository: monzoApp.repository,
      now: () => NOW,
      send: vi.fn(),
    });
    expect(await warnings.check('https://budget.test')).toEqual([]);
  });

  it('treats a card it hasn’t noted before as green', async () => {
    const { category, spend } = await seed();
    await spend(await category('Food'), -1000);
    await monzoApp.repository.settings.setSetting('warningState', {});
    expect(await sync()).toEqual(['overspent', 'forecast']);
  });

  it('never stops a sync when the warnings can’t be worked out', async () => {
    vi.spyOn(monzoApp.repository.accounts, 'listAccounts').mockRejectedValueOnce(
      new Error('Database down'),
    );
    expect(await sync()).toEqual([]);
    expect(seeded.logs).toContain('[push] Couldn’t check the warnings {"error":"Database down"}');
  });
});

describe('choosing what to be told about', () => {
  const NO_COUNTS = { overspent: 0, bills: 0, forecast: 0, uncategorised: 0, autoBudget: 0 };

  it('starts with everything on, and changes one kind at a time', async () => {
    const all = await monzoApp.call.body('GET', '/settings/notifications');
    expect(all).toEqual({
      overspent: { notify: true, badge: true },
      bills: { notify: true, badge: true },
      forecast: { notify: true, badge: true },
      uncategorised: { notify: true, badge: true },
      autoBudget: { notify: true, badge: true },
    });
    const bills = { notify: false, badge: true };
    expect(await monzoApp.call.body('PUT', '/settings/notifications/bills', bills)).toEqual({
      ...all,
      bills,
    });
    const forecast = { notify: true, badge: false };
    await monzoApp.call('PUT', '/settings/notifications/forecast', forecast);
    expect(await monzoApp.call.body('GET', '/settings/notifications')).toEqual({
      ...all,
      bills,
      forecast,
    });
    expect(await monzoApp.call.status('PUT', '/settings/notifications/weather', bills)).toBe(400);
    expect(
      await monzoApp.call.status('PUT', '/settings/notifications/bills', { notify: true }),
    ).toBe(400);
  });

  it('says nothing of a kind that’s off, nor brings it up once it’s on again', async () => {
    const { category, spend } = await seed();
    await monzoApp.call('POST', '/push/subscriptions', phone);
    await sync();
    await monzoApp.call('PUT', '/settings/notifications/overspent', { notify: false, badge: true });
    await spend(await category('Food'), -1000);
    expect(await sync()).toEqual(['forecast']);
    expect(monzoApp.pushes.map((push) => push.payload)).toEqual([
      expect.objectContaining({ card: 'forecast', badge: 2 }),
    ]);
    await monzoApp.call('PUT', '/settings/notifications/overspent', { notify: true, badge: true });
    expect(await sync()).toEqual([]);
  });

  it('leaves a kind whose badge is off out of the number, but still notifies', async () => {
    const { category, spend } = await seed();
    await monzoApp.call('POST', '/push/subscriptions', phone);
    await sync();
    await monzoApp.call('PUT', '/settings/notifications/overspent', { notify: true, badge: false });
    await spend(await category('Food'), -1000);
    await sync();
    expect(monzoApp.pushes.map((push) => [push.payload['card'], push.payload['badge']])).toEqual([
      ['overspent', 1],
      ['forecast', 1],
    ]);
  });

  it('counts what needs a look, with running out of money as one', async () => {
    const { category, spend } = await seed();
    expect(await monzoApp.call.body('GET', '/notifications/counts')).toEqual(NO_COUNTS);
    await spend(await category('Food'), -1000);
    await spend(await category('Fun'), -1000);
    expect(await monzoApp.call.body('GET', '/notifications/counts')).toEqual({
      ...NO_COUNTS,
      overspent: 2,
      forecast: 1,
    });
  });
});

describe('a notice about auto budget', () => {
  const message = {
    card: 'autoBudget',
    title: 'Auto budget ran',
    body: '',
    url: '/history',
  } as const;
  const notifyFrom = async () => {
    const send = vi.fn(() => Promise.resolve());
    await new Warnings({ repository: monzoApp.repository, now: () => NOW, send }).notify(
      message,
      'https://budget.test',
    );
    return send;
  };

  it('carries the number for the app’s icon', async () => {
    await monzoApp.call('POST', '/push/subscriptions', phone);
    const send = await notifyFrom();
    expect(send).toHaveBeenCalledWith({
      subscription: phone,
      payload: JSON.stringify({ ...message, badge: 0 }),
      origin: 'https://budget.test',
    });
  });

  it('isn’t sent, or counted for, with no device to tell or once switched off', async () => {
    const accounts = vi.spyOn(monzoApp.repository.accounts, 'listAccounts');
    expect(await notifyFrom()).not.toHaveBeenCalled();
    await monzoApp.call('POST', '/push/subscriptions', phone);
    await monzoApp.call('PUT', '/settings/notifications/autoBudget', {
      notify: false,
      badge: true,
    });
    expect(await notifyFrom()).not.toHaveBeenCalled();
    expect(accounts).not.toHaveBeenCalled();
  });

  it('is still sent when the number can’t be worked out', async () => {
    await monzoApp.call('POST', '/push/subscriptions', phone);
    vi.spyOn(monzoApp.repository.accounts, 'listAccounts').mockRejectedValueOnce(
      new Error('Database down'),
    );
    const send = await notifyFrom();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ payload: JSON.stringify({ ...message, badge: null }) }),
    );
    expect(seeded.logs).toContain(
      '[push] Couldn’t count what needs a look {"error":"Database down"}',
    );
  });
});

describe('sending with the Web Push protocol', () => {
  it('signs with the app’s keys, naming the app’s https address or else a placeholder', async () => {
    const send = vi.mocked(sendNotification);
    const sender = webPushSender('auth-secret');
    await sender({ subscription: phone, payload: 'hello', origin: 'https://budget.test' });
    await sender({ subscription: phone, payload: 'hello', origin: 'http://localhost:5173' });
    const { publicKey, privateKey } = vapidKeys('auth-secret');
    expect(send.mock.calls.map((call) => call[2]?.vapidDetails)).toEqual([
      { subject: 'https://budget.test', publicKey, privateKey },
      { subject: 'mailto:budget@example.com', publicKey, privateKey },
    ]);
    expect(send).toHaveBeenCalledWith(phone, 'hello', expect.objectContaining({ TTL: 86_400 }));
  });
});
