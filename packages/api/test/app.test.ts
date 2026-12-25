import { log } from '../src/log.ts';
import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, inTextOrder } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp, ownersReport } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let testApp: TestApp;

beforeEach(async () => {
  testApp = await createTestApp({ cronSecret: 'cron-secret' });
});

afterEach(async () => {
  await testApp.close();
});

async function seedBudget() {
  const bills = (await testApp.call('POST', '/groups', { name: 'Bills' })).body;
  const fun = (await testApp.call('POST', '/groups', { name: 'Fun' })).body;
  const rent = (await testApp.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
  const power = (await testApp.call('POST', '/categories', { groupId: bills.id, name: 'Power' })).body;
  const games = (await testApp.call('POST', '/categories', { groupId: fun.id, name: 'Games' })).body;
  const account = (await testApp.call('POST', '/accounts', { name: 'Current', type: 'current', startingBalance: 300_000 })).body;
  return { bills, fun, rent, power, games, account };
}

describe('auth', () => {
  it('serves health checks without signing in', async () => {
    const response = await testApp.app.request('/api/health');
    expect(await response.json()).toEqual({ ok: true });
  });

  it('rejects a wrong password', async () => {
    const response = await testApp.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'nope' }),
    });
    expect(response.status).toBe(401);
  });

  it('requires a session for everything else', async () => {
    expect((await testApp.app.request('/api/accounts')).status).toBe(401);
    expect((await testApp.app.request('/api/accounts', { headers: { authorization: 'Bearer junk' } })).status).toBe(401);
    expect((await testApp.app.request('/api/accounts', { headers: { authorization: 'junk' } })).status).toBe(401);
  });
});

async function signedIn(app: TestApp) {
  const login = await app.app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'secret' }),
  });
  const { token } = (await login.json()) as { token: string };
  return (path: string, etag?: string) =>
    app.app.request(path, { headers: { authorization: `Bearer ${token}`, ...(etag && { 'if-none-match': etag }) } });
}

describe('browser caching', () => {
  it('answers "not modified" until the data or the day changes, from the app or the bank alike', async () => {
    const get = await signedIn(testApp);
    const first = await get('/api/dashboard');
    const etag = first.headers.get('etag') as string;
    expect(first.status).toBe(200);
    expect(first.headers.get('cache-control')).toBe('private, no-cache');
    const unchanged = await get('/api/dashboard', etag);
    expect(unchanged.status).toBe(304);
    expect(await unchanged.text()).toBe('');
    expect((await get('/api/recurring/suggestions?scope=recent')).status).toBe(200);
    expect((await get('/api/dashboard', etag)).status).toBe(304);

    await testApp.call('POST', '/groups', { name: 'Bills' });
    const afterChange = await get('/api/dashboard', etag);
    expect(afterChange.status).toBe(200);
    const next = afterChange.headers.get('etag') as string;
    expect(next).not.toBe(etag);

    const account = (await testApp.call('POST', '/accounts', { name: 'Current', type: 'current' })).body;
    const before = (await get('/api/accounts')).headers.get('etag') as string;
    await testApp.repository.imports.importTransactions(account.id, [
      { importId: 'w1', date: '2026-12-14', amount: -500, payee: 'Cafe', memo: '' },
    ]);
    const afterImport = await get('/api/accounts', before);
    expect(afterImport.status).toBe(200);
    const accountsEtag = afterImport.headers.get('etag') as string;

    testApp.setNow(new Date('2026-12-15T09:00:00Z'));
    expect((await get('/api/accounts', accountsEtag)).status).toBe(200);
  });

  it('reads payees and their duplicates again only once something they show has changed', async () => {
    const get = await signedIn(testApp);
    const paths = ['/api/payees', '/api/payees/similar'];
    const etags = async () => Promise.all(paths.map(async (path) => (await get(path)).headers.get('etag') as string));
    const statuses = async (known: string[]) => Promise.all(paths.map(async (path, index) => (await get(path, known.at(index))).status));
    const account = (await testApp.call('POST', '/accounts', { name: 'Current', type: 'current' })).body;
    const changes = [
      () =>
        testApp.repository.imports.importTransactions(account.id, [
          { importId: 'p1', date: '2026-12-14', amount: -500, payee: 'Cafe', memo: '' },
        ]),
      () => testApp.call('PUT', '/payees/tags', { payee: 'Cafe', tags: ['treats'] }),
      () => testApp.call('POST', '/payees/not-same', { payees: ['Cafe', 'Cafes'] }),
      () => testApp.call('POST', '/payees/merge', { payees: ['Cafe'], name: 'Coffee', addRules: true }),
    ];
    for (const change of changes) {
      const known = await etags();
      expect(await statuses(known)).toEqual([304, 304]);
      await change();
      expect(await statuses(known)).toEqual([200, 200]);
    }
  });

  it('lets the browser keep only what is read from the database, and only when it was sent', async () => {
    const get = await signedIn(testApp);
    expect((await get('/api/budget/2026-12')).headers.get('etag')).toMatch(/^W\/"/);
    expect((await get('/api/transactions')).headers.get('etag')).toBeNull();
    expect((await get('/api/budget/2026-13')).headers.get('etag')).toBeNull();
    expect((await testApp.app.request('/api/dashboard')).headers.get('etag')).toBeNull();
  });

  it('never answers "not modified" to another deployment', async () => {
    const other = await createTestApp({ buildId: 'dpl_2' });
    try {
      const etag = (await (await signedIn(other))('/api/dashboard')).headers.get('etag');
      expect(etag).toMatch(/^W\/"dpl_2\./);
    } finally {
      await other.close();
    }
  });
});

describe('categories', () => {
  it('creates, lists, renames, hides and deletes groups and categories', async () => {
    const { bills, fun, rent, games } = await seedBudget();
    expect(fun.sortOrder).toBe(bills.sortOrder + 1);

    let listed = (await testApp.call('GET', '/categories')).body;
    expect(listed.groups.map((group: { name: string }) => group.name)).toEqual(['Bills', 'Fun']);
    expect(listed.categories).toHaveLength(3);

    expect((await testApp.call('PATCH', `/groups/${String(fun.id)}`, { name: 'Wants' })).body.name).toBe('Wants');
    expect((await testApp.call('PATCH', `/categories/${String(rent.id)}`, { hidden: true, name: 'Mortgage' })).body).toMatchObject({
      hidden: true,
      name: 'Mortgage',
    });
    expect((await testApp.call('PATCH', `/categories/${String(games.id)}`, { groupId: bills.id })).body.groupId).toBe(bills.id);

    expect((await testApp.call('DELETE', `/categories/${String(rent.id)}`)).status).toBe(200);
    expect((await testApp.call('DELETE', `/groups/${String(bills.id)}`)).status).toBe(200);
    listed = (await testApp.call('GET', '/categories')).body;
    expect(listed.groups.map((group: { name: string }) => group.name)).toEqual(['Wants']);
    expect(listed.categories).toHaveLength(0);
  });

  it('returns 404 for unknown groups and categories', async () => {
    expect((await testApp.call('POST', '/categories', { groupId: 'missing', name: 'X' })).status).toBe(404);
    expect((await testApp.call('PATCH', '/groups/missing', { name: 'X' })).status).toBe(404);
    expect((await testApp.call('DELETE', '/groups/missing')).status).toBe(404);
    expect((await testApp.call('PATCH', '/categories/missing', { name: 'X' })).status).toBe(404);
    expect((await testApp.call('PATCH', '/categories/missing', { groupId: 'missing' })).status).toBe(404);
    expect((await testApp.call('DELETE', '/categories/missing')).status).toBe(404);
  });

  it('rejects malformed JSON', async () => {
    const response = await testApp.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    expect(response.status).toBe(400);
  });

  it('validates input', async () => {
    const response = await testApp.call('POST', '/groups', { name: '   ' });
    expect(response.status).toBe(400);
  });
});

describe('budget', () => {
  it('assigns income to categories and tracks spending', async () => {
    const { rent, power, account } = await seedBudget();
    let budget = (await testApp.call('GET', '/budget/2026-12')).body;
    expect(budget.readyToAssign).toBe(300_000);

    await testApp.call('PUT', `/budget/2026-12/categories/${String(rent.id)}`, { amount: 120_000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${String(power.id)}`, { amount: 10_000 });
    await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-05',
      amount: -4000,
      payee: 'Power Co',
      categoryId: power.id,
    });

    budget = (await testApp.call('GET', '/budget/2026-12')).body;
    expect(budget.readyToAssign).toBe(170_000);
    expect(budget.groups[0].categories[1]).toMatchObject({ assigned: 10_000, activity: -4000, available: 6000 });

    await testApp.call('PUT', `/budget/2026-12/categories/${String(power.id)}`, { amount: 0 });
    budget = (await testApp.call('GET', '/budget/2026-12')).body;
    expect(budget.groups[0].categories[1]).toMatchObject({ assigned: 0, available: -4000 });
  });

  it('lists the transactions a category’s activity is made of, adding up to it', async () => {
    const { rent, power, games, account } = await seedBudget();
    const outside = (await testApp.call('POST', '/accounts', { name: 'House', type: 'current', onBudget: false })).body;
    const add = async ({
      payee,
      amount,
      date,
      extra = {},
    }: {
      payee: string;
      amount: number;
      date: string;
      extra?: Record<string, unknown>;
    }) =>
      (await testApp.call('POST', '/transactions', { accountId: account.id, date, amount, payee, categoryId: power.id, ...extra })).body;
    const activity = (month: string, id: string = power.id) => testApp.call('GET', `/budget/${month}/categories/${id}/activity`);

    await add({ payee: 'Before the budget', amount: -100, date: '2026-11-20' });
    await add({ payee: 'Power Co', amount: -4000, date: '2026-12-05' });
    await add({ payee: 'Refund', amount: 500, date: '2026-12-09' });
    await add({ payee: 'Rent', amount: -9000, date: '2026-12-06', extra: { categoryId: rent.id } });
    await add({ payee: 'Next month', amount: -300, date: '2027-01-02' });
    await add({ payee: 'Not on the budget', amount: -200, date: '2026-12-07', extra: { accountId: outside.id } });
    const shop = await add({ payee: 'Big shop', amount: -1000, date: '2026-12-07' });
    await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, {
      splits: [
        { categoryId: power.id, amount: -600 },
        { categoryId: power.id, amount: -100, payee: 'Top-up' },
        { categoryId: games.id, amount: -300 },
      ],
    });

    const { status, body } = await activity('2026-12');
    expect(status).toBe(200);
    const item = { id: expect.any(String), account: 'Current', split: false };
    expect(body).toEqual([
      { ...item, date: '2026-12-09', payee: 'Refund', amount: 500 },
      { ...item, date: '2026-12-07', payee: 'Big shop', amount: -600, split: true },
      { ...item, date: '2026-12-07', payee: 'Top-up', amount: -100, split: true },
      { ...item, date: '2026-12-05', payee: 'Power Co', amount: -4000 },
    ]);
    const budget = (await testApp.call('GET', '/budget/2026-12')).body;
    expect(budget.groups[0].categories[1].activity).toBe(-4200);
    expect((await activity('2026-11')).body).toEqual([]);
    expect((await activity('2026-12', games.id)).body).toHaveLength(1);
    expect((await activity('2026-12', 'missing')).status).toBe(404);
  });

  it('moves money between categories', async () => {
    const { rent, games } = await seedBudget();
    await testApp.call('PUT', `/budget/2026-12/categories/${String(rent.id)}`, { amount: 100_000 });
    const moved = await testApp.call('POST', '/budget/2026-12/move', {
      fromCategoryId: rent.id,
      toCategoryId: games.id,
      amount: 2500,
    });
    expect(moved.status).toBe(200);
    const budget = (await testApp.call('GET', '/budget/2026-12')).body;
    expect(budget.groups[0].categories[0].assigned).toBe(97_500);
    expect(budget.groups[1].categories[0].assigned).toBe(2500);
  });

  it('puts a month’s assigned money back in Ready to Assign', async () => {
    const { rent, power } = await seedBudget();
    await testApp.call('PUT', `/budget/2026-12/categories/${String(rent.id)}`, { amount: 100_000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${String(power.id)}`, { amount: 5000 });
    await testApp.call('PUT', `/budget/2027-01/categories/${String(rent.id)}`, { amount: 1000 });
    expect((await testApp.call('POST', '/budget/2026-12/reset')).status).toBe(200);
    expect((await testApp.call('GET', '/budget/2026-12')).body.assigned).toBe(0);
    expect((await testApp.call('GET', '/budget/2027-01')).body.assigned).toBe(1000);
  });

  it('leaves nothing available: unspent money goes back to Ready to Assign, and overspending comes out of it', async () => {
    const { rent, power, account } = await seedBudget();
    await testApp.call('PUT', `/budget/2026-11/categories/${String(power.id)}`, { amount: 2000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${String(rent.id)}`, { amount: 100_000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${String(power.id)}`, { amount: 5000 });
    await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-05',
      amount: -30_000,
      payee: 'Landlord',
      categoryId: rent.id,
    });
    await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-06',
      amount: -9000,
      payee: 'Power Co',
      categoryId: power.id,
    });
    const before = (await testApp.call('GET', '/budget/2026-12')).body;
    expect((await testApp.call('POST', '/budget/2026-12/reset-available')).status).toBe(200);
    const after = (await testApp.call('GET', '/budget/2026-12')).body;
    const lines = after.groups.flatMap((group: { categories: { name: string }[] }) => group.categories);
    expect(lines.find((line: { name: string }) => line.name === 'Rent')).toMatchObject({ assigned: 30_000, available: 0 });
    expect(lines.find((line: { name: string }) => line.name === 'Power')).toMatchObject({ assigned: 7000, available: 0 });
    expect(after.available).toBe(0);
    expect(after.readyToAssign).toBe(before.readyToAssign + 70_000 - 2000);
    const next = (await testApp.call('GET', '/budget/2027-01')).body;
    expect(next).toMatchObject({ overspentLastMonth: 0, readyToAssign: after.readyToAssign });
  });

  it('moves money to and from Ready to Assign', async () => {
    const { rent } = await seedBudget();
    await testApp.call('POST', '/budget/2026-12/move', { fromCategoryId: INCOME_CATEGORY_ID, toCategoryId: rent.id, amount: 5000 });
    let budget = (await testApp.call('GET', '/budget/2026-12')).body;
    expect(budget.groups[0].categories[0].assigned).toBe(5000);
    expect(budget.readyToAssign).toBe(295_000);
    await testApp.call('POST', '/budget/2026-12/move', { fromCategoryId: rent.id, toCategoryId: INCOME_CATEGORY_ID, amount: 2000 });
    budget = (await testApp.call('GET', '/budget/2026-12')).body;
    expect(budget.readyToAssign).toBe(297_000);
    expect(
      (await testApp.call('POST', '/budget/2026-12/move', { fromCategoryId: rent.id, toCategoryId: 'missing', amount: 100 })).status,
    ).toBe(404);
    expect((await testApp.call('GET', '/budget/2026-12')).body.groups[0].categories[0].assigned).toBe(3000);
    const tooMuch = await testApp.call('POST', '/budget/2026-12/move', {
      fromCategoryId: rent.id,
      toCategoryId: INCOME_CATEGORY_ID,
      amount: 5000,
    });
    expect(tooMuch).toMatchObject({ status: 400, body: { error: 'Rent only has £30.00 to move' } });
    const more = await testApp.call('POST', '/budget/2026-12/move', {
      fromCategoryId: INCOME_CATEGORY_ID,
      toCategoryId: rent.id,
      amount: 9_999_999,
    });
    expect(more.body.error).toBe('Ready to Assign only has £2,970.00 to move');
    expect((await testApp.call('GET', '/budget/2026-12')).body.groups[0].categories[0].assigned).toBe(3000);
  });

  it('lists a category’s transactions, split ones included', async () => {
    const { rent, power, account } = await seedBudget();
    const spend = async (payee: string, categoryId: string | null) =>
      (await testApp.call('POST', '/transactions', { accountId: account.id, date: '2026-12-05', amount: -3000, payee, categoryId })).body;
    await spend('Landlord', rent.id);
    await spend('Power Co', power.id);
    const shop = await spend('Shop', null);
    await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1000 },
        { categoryId: power.id, amount: -2000 },
      ],
    });
    const payees = async (category: string) =>
      (await testApp.call('GET', `/transactions?q=${encodeURIComponent(`category = ${category} and month = 2026-12`)}`)).body.items.map(
        (item: { payee: string }) => item.payee,
      );
    expect(await payees('Rent')).toEqual(expect.arrayContaining(['Landlord', 'Shop']));
    expect(await payees('Rent')).toHaveLength(2);
    expect(await payees('Power')).toEqual(expect.arrayContaining(['Power Co', 'Shop']));
  });

  it('refuses to assign to reserved or unknown categories', async () => {
    expect((await testApp.call('PUT', `/budget/2026-12/categories/${INCOME_CATEGORY_ID}`, { amount: 1 })).status).toBe(400);
    expect((await testApp.call('PUT', '/budget/2026-12/categories/missing', { amount: 1 })).status).toBe(404);
    expect((await testApp.call('GET', '/budget/2026-13')).status).toBe(400);
  });

  it('leaves off-budget accounts out of the budget', async () => {
    await testApp.call('POST', '/accounts', { name: 'Pension', type: 'savings', onBudget: false, startingBalance: 999 });
    expect((await testApp.call('GET', '/budget/2026-12')).body.readyToAssign).toBe(0);
  });
});

describe('accounts', () => {
  it('creates accounts with a starting balance and computes balances', async () => {
    const created = await testApp.call('POST', '/accounts', {
      name: 'Joint',
      type: 'current',
      startingBalance: 12_345,
      startingDate: '2026-11-30',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Joint', balance: 12_345, bank: null, currency: 'GBP' });
    const transactions = (await testApp.call('GET', `/transactions?accountId=${String(created.body.id)}`)).body.items;
    expect(transactions).toEqual([
      expect.objectContaining({ date: '2026-11-30', payee: 'Starting balance', categoryId: INCOME_CATEGORY_ID }),
    ]);

    const empty = (await testApp.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
    expect(empty.balance).toBe(0);
    expect((await testApp.call('GET', `/transactions?accountId=${String(empty.id)}`)).body.items).toEqual([]);
  });

  it('updates and deletes accounts', async () => {
    const account = (await testApp.call('POST', '/accounts', { name: 'Old', type: 'current' })).body;
    const updated = await testApp.call('PATCH', `/accounts/${String(account.id)}`, { name: 'New', closed: true });
    expect(updated.body).toMatchObject({ name: 'New', closed: true });
    expect((await testApp.call('GET', '/accounts')).body).toHaveLength(1);
    expect((await testApp.call('DELETE', `/accounts/${String(account.id)}`)).status).toBe(200);
    expect((await testApp.call('GET', '/accounts')).body).toEqual([]);
    expect((await testApp.call('PATCH', `/accounts/${String(account.id)}`, { name: 'X' })).status).toBe(404);
    expect((await testApp.call('DELETE', `/accounts/${String(account.id)}`)).status).toBe(404);
  });
});

describe('transactions', () => {
  it('creates, filters, updates and deletes transactions', async () => {
    const { account, rent } = await seedBudget();
    const created = await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-11-02',
      amount: -500,
      payee: 'Shop',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ categoryId: null, source: 'manual', memo: '' });

    expect((await testApp.call('GET', `/transactions?q=${encodeURIComponent('month = 2026-11')}`)).body.items).toHaveLength(1);
    expect((await testApp.call('GET', '/transactions?uncategorised=true')).body.items).toHaveLength(1);
    expect((await testApp.call('GET', '/transactions?uncategorised=false')).body.items).toHaveLength(2);

    const updated = await testApp.call('PATCH', `/transactions/${String(created.body.id)}`, { categoryId: rent.id, memo: 'note' });
    expect(updated.body).toMatchObject({ categoryId: rent.id, memo: 'note' });
    const transfer = await testApp.call('PATCH', `/transactions/${String(created.body.id)}`, { categoryId: TRANSFER_CATEGORY_ID });
    expect(transfer.status).toBe(400);
    expect(transfer.body.error).toMatch(/account a transfer goes to/);
    const noAccount = await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-11-03',
      amount: -1,
      categoryId: TRANSFER_CATEGORY_ID,
    });
    expect(noAccount.status).toBe(400);

    expect((await testApp.call('DELETE', `/transactions/${String(created.body.id)}`)).status).toBe(200);
    expect((await testApp.call('DELETE', `/transactions/${String(created.body.id)}`)).status).toBe(404);
    expect((await testApp.call('PATCH', `/transactions/${String(created.body.id)}`, { memo: 'x' })).status).toBe(404);
  });

  it('searches transactions with a query, together with other filters', async () => {
    const { rent, power, account } = await seedBudget();
    const spend = async ({ payee, amount, categoryId }: { payee: string; amount: number; categoryId: string | null }) =>
      (await testApp.call('POST', '/transactions', { accountId: account.id, date: '2026-12-05', amount, payee, categoryId })).body;
    await spend({ payee: 'Landlord', amount: -90_000, categoryId: rent.id });
    await spend({ payee: 'Power Co', amount: -3000, categoryId: power.id });
    const shop = await spend({ payee: 'Shop', amount: -3000, categoryId: null });
    await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1000 },
        { categoryId: power.id, amount: -2000 },
      ],
    });
    await spend({ payee: 'Employer', amount: 200_000, categoryId: INCOME_CATEGORY_ID });
    const search = async (query: string, extra = '') =>
      (await testApp.call('GET', `/transactions?q=${encodeURIComponent(query)}${extra}`)).body.items?.map(
        (item: { payee: string }) => item.payee,
      );
    expect(await search('category = power')).toEqual(expect.arrayContaining(['Power Co', 'Shop']));
    expect(await search('category = power')).toHaveLength(2);
    expect(await search('(amount < 50 or payee ~ land) and not category = power')).toEqual(['Landlord']);
    expect(await search('category = "Ready to Assign" and account = current and payee != "starting balance"')).toEqual(['Employer']);
    expect(await search('direction = out', `&accountId=${String(account.id)}&limit=1`)).toHaveLength(1);
    expect(await search('nothing like this')).toEqual([]);
    expect(await search('')).toHaveLength(5);
    expect(await search('direction = out order by amount desc', '&sort=payee&order=asc')).toEqual(['Shop', 'Power Co', 'Landlord']);
    expect(await search('order by payee')).toHaveLength(5);
    expect(await search('split = yes and payee = shop')).toEqual(['Shop']);
    const bad = await testApp.call('GET', `/transactions?q=${encodeURIComponent('amount > lots')}`);
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('Expected an amount for amount, like 12.50');
  });

  it('pages through transactions newest first, with stable cursors', async () => {
    const account = (await testApp.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
    for (const [date, payee] of [
      ['2026-12-01', 'a'],
      ['2026-12-03', 'b'],
      ['2026-12-02', 'c'],
      ['2026-12-03', 'd'],
      ['2026-12-02', 'e'],
    ]) {
      await testApp.call('POST', '/transactions', { accountId: account.id, date, amount: -100, payee });
    }
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: { items: { payee: string }[]; nextCursor: string | null } = (
        await testApp.call('GET', `/transactions?limit=2${cursor ? `&cursor=${cursor}` : ''}`)
      ).body;
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((transaction: { payee: string }) => transaction.payee));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(['d', 'b', 'e', 'c', 'a']);

    const all = (await testApp.call('GET', '/transactions')).body;
    expect(all.nextCursor).toBeNull();
    expect((await testApp.call('GET', '/transactions?limit=0')).status).toBe(400);
    expect((await testApp.call('GET', '/transactions?limit=x')).status).toBe(400);
    expect((await testApp.call('GET', '/transactions?cursor=junk')).body).toEqual({ error: 'That page link is no longer valid' });
    const notArray = Buffer.from(JSON.stringify({ a: 1 })).toString('base64url');
    expect((await testApp.call('GET', `/transactions?cursor=${notArray}`)).status).toBe(400);
  });

  it('makes transactions uncategorised when their category is deleted', async () => {
    const { account, rent } = await seedBudget();
    const created = (
      await testApp.call('POST', '/transactions', { accountId: account.id, date: '2026-12-01', amount: -1, categoryId: rent.id })
    ).body;
    await testApp.call('DELETE', `/categories/${String(rent.id)}`);
    const [transaction] = (await testApp.call('GET', '/transactions?uncategorised=true')).body.items;
    expect(transaction.id).toBe(created.id);
  });

  it('rejects unknown accounts and categories', async () => {
    const { account } = await seedBudget();
    expect((await testApp.call('POST', '/transactions', { accountId: 'missing', date: '2026-12-01', amount: 1 })).status).toBe(404);
    expect(
      (await testApp.call('POST', '/transactions', { accountId: account.id, date: '2026-12-01', amount: 1, categoryId: 'x' })).status,
    ).toBe(404);
  });
});

describe('syncing in the background, and errors', () => {
  it('runs the daily sync from Vercel Cron with the cron secret', async () => {
    expect((await testApp.app.request('/api/cron/sync')).status).toBe(403);
    expect((await testApp.app.request('/api/cron/sync', { headers: { authorization: 'Bearer wrong' } })).status).toBe(403);
    const response = await testApp.app.request('/api/cron/sync', { headers: { authorization: 'Bearer cron-secret' } });
    expect(await ownersReport(response)).toEqual({ results: [], pots: { live: false, plan: null, made: [] }, webhooks: [], warned: [] });
  });

  it('returns 404 for unknown links and accounts', async () => {
    expect((await testApp.call('POST', '/bank/links/missing/complete', {})).status).toBe(404);
    expect((await testApp.call('POST', '/accounts/missing/sync')).status).toBe(404);
  });

  it('turns unexpected errors into a 500', async () => {
    vi.spyOn(testApp.repository.accounts, 'listAccounts').mockRejectedValueOnce(new Error('boom'));
    const error = vi.spyOn(log, 'error').mockImplementationOnce(() => undefined);
    expect(await testApp.call('GET', '/accounts')).toEqual({ status: 500, body: { error: 'Something went wrong' } });
    expect(error).toHaveBeenCalledWith(new Error('boom'));
  });
});

describe('without Monzo set up', () => {
  it('explains that syncing is off', async () => {
    const app = await createTestApp({ monzo: false });
    expect((await app.call('GET', '/bank/status')).body).toEqual({ enabled: false });
    const response = await app.call('POST', '/bank/links', { redirectOrigin: 'http://x.test' });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/MONZO_CLIENT_ID/);
    await app.close();
  });

  it('skips the cron sync', async () => {
    const app = await createTestApp({ monzo: false, cronSecret: 'c' });
    const response = await app.app.request('/api/cron/sync', { headers: { authorization: 'Bearer c' } });
    expect(await ownersReport(response)).toEqual({ results: [] });
    await app.close();
  });
});

describe('Monzo', () => {
  let monzoApp: TestApp;
  beforeEach(async () => {
    monzoApp = await createTestApp();
  });
  afterEach(async () => {
    await monzoApp.close();
  });

  async function signInAtMonzo(link: string, query = '') {
    const url = new URL(link);
    const response = await monzoApp.monzoMock.request(`${url.pathname}${url.search}${query}`);
    return new URL(response.headers.get('location') as string);
  }

  async function link() {
    const started = await monzoApp.call('POST', '/bank/links', { redirectOrigin: 'http://localhost:5173' });
    expect(started.status).toBe(201);
    const url = new URL(started.body.link);
    expect(url.origin + url.pathname).toBe('http://monzo.test/auth');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5173/bank/callback');
    const callback = await signInAtMonzo(started.body.link);
    const reference = callback.searchParams.get('state') as string;
    const code = callback.searchParams.get('code');

    const pending = await monzoApp.call('POST', `/bank/links/${reference}/complete`, { code });
    expect(pending).toEqual({
      status: 409,
      body: {
        error: 'Open the Monzo app and allow access to your account, then press Continue.',
        code: 'approval_pending',
      },
    });
    expect((await monzoApp.repository.bankLinks.getBankLink(reference)).status).toBe('pending');
    const completed = await monzoApp.call('POST', `/bank/links/${reference}/complete`, { code });
    expect(completed.status).toBe(200);
    return { reference, accountIds: completed.body.accountIds as string[] };
  }

  it('says that Monzo is set up', async () => {
    expect((await monzoApp.call('GET', '/bank/status')).body).toEqual({ enabled: true });
  });

  it('links Monzo, imports its history and keeps its tokens encrypted', async () => {
    const { reference, accountIds } = await link();
    expect(accountIds).toHaveLength(1);
    const [account, ...pots] = (await monzoApp.call('GET', '/accounts')).body;
    expect(account).toMatchObject({
      name: 'Monzo Current Account ••1234',
      balance: 120_790,
      pot: null,
      bank: {
        status: 'linked',
        accessExpiresAt: '2027-03-14T12:00:00.000Z',
      },
    });
    expect(pots.toSorted((first: { name: string }, second: { name: string }) => first.name.localeCompare(second.name))).toEqual([
      expect.objectContaining({ name: 'Bills', balance: 0, pot: { accountId: account.id, potId: 'pot_mock_bills', spentOn: null } }),
      expect.objectContaining({
        name: 'Holiday',
        type: 'savings',
        balance: 10_000,
        bankBalance: 10_000,
        pot: { accountId: account.id, potId: 'pot_mock_holiday', spentOn: null },
      }),
      expect.objectContaining({ name: 'Later', balance: 0, pot: { accountId: account.id, potId: 'pot_mock_later', spentOn: null } }),
    ]);
    const payees = (await monzoApp.call('GET', `/transactions?accountId=${String(account.id)}`)).body.items.map(
      (transaction: { payee: string }) => transaction.payee,
    );
    expect(payees.toSorted(inTextOrder)).toEqual(['ACME Payroll', 'Grocer & Co', 'Landlord Ltd', 'Starting balance', 'Transfer']);
    expect((await monzoApp.repository.bankLinks.getBankLink(reference)).externalId).toBe('user_mock');
    const stored = await monzoApp.repository.bankLinks.getBankToken(reference);
    expect(stored).not.toContain('access_');
  });

  it('syncs new transactions, refreshing the access token when it expires', async () => {
    const { accountIds } = await link();
    await monzoApp.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '-7.50', name: 'Cinema', date: '2026-12-15' }),
    });
    monzoApp.setNow(new Date('2026-12-15T19:00:00Z'));
    expect((await monzoApp.call('POST', `/accounts/${String(accountIds[0])}/sync`)).body).toEqual({
      accountId: accountIds[0],
      imported: 1,
    });
  });

  it('counts new money as income once its payee has been, and syncs every account at once', async () => {
    const [accountId] = (await link()).accountIds;
    const { items } = (await monzoApp.call('GET', '/transactions')).body;
    const salary = items.find((transaction: { payee: string }) => transaction.payee === 'ACME Payroll');
    await monzoApp.call('PATCH', `/transactions/${String(salary.id)}`, { categoryId: INCOME_CATEGORY_ID });
    await monzoApp.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '100.00', name: 'ACME Payroll', date: '2026-12-14' }),
    });
    monzoApp.setNow(new Date('2026-12-15T06:00:00Z'));
    expect((await monzoApp.call('POST', `/accounts/${String(accountId)}/sync`)).body).toEqual({
      accountId,
      imported: 1,
      income: [{ date: '2026-12-14', payee: 'ACME Payroll', amount: 10_000 }],
    });
    expect((await monzoApp.call('POST', '/bank/sync')).body.results).toEqual([{ accountId, imported: 0 }]);
    const bonus = (await monzoApp.call('GET', '/transactions')).body.items.find(
      (transaction: { amount: number; payee: string }) => transaction.amount === 10_000 && transaction.payee === 'ACME Payroll',
    );
    expect(bonus.categoryId).toBe(INCOME_CATEGORY_ID);
    expect((await monzoApp.call('GET', '/accounts')).body[0].balance).toBe(130_790);
  });

  it('imports a large history in batches, skipping what it already has', async () => {
    const { accountIds } = await link();
    const history = Array.from({ length: 12_000 }, (_item, index) => ({
      importId: `bulk_${String(index)}`,
      date: '2026-01-01',
      amount: -100,
      payee: `Shop ${String(index)}`,
      memo: '',
    }));
    expect(await monzoApp.repository.imports.importTransactions(accountIds[0] as string, history)).toBe(12_000);
    expect(await monzoApp.repository.imports.importTransactions(accountIds[0] as string, history)).toBe(0);
  });

  it('asks you to reconnect when Monzo stops sharing data, and reconnects the same account', async () => {
    const { accountIds } = await link();
    await monzoApp.monzoMock.request('/mock/expire', { method: 'POST' });
    const failed = await monzoApp.call('POST', `/accounts/${String(accountIds[0])}/sync`);
    expect(failed.status).toBe(409);
    expect(failed.body.code).toBe('reconnect_required');
    expect((await monzoApp.call('GET', '/accounts')).body[0].bank.status).toBe('expired');
    expect((await monzoApp.call('POST', '/bank/sync')).body.results[0].error).toMatch(/re-approve access every 90 days/);

    const again = await link();
    expect(again.accountIds).toEqual(accountIds);
    const [account] = (await monzoApp.call('GET', '/accounts')).body;
    expect(account.bank.status).toBe('linked');
    expect((await monzoApp.call('GET', '/transactions')).body.items).toHaveLength(6);
  });

  it('reports a Monzo sign-in the user refused', async () => {
    const started = await monzoApp.call('POST', '/bank/links', { redirectOrigin: 'http://x.test' });
    const callback = await signInAtMonzo(started.body.link, '&deny=1');
    expect(callback.searchParams.get('error')).toBe('access_denied');
    const reference = callback.searchParams.get('state');
    expect((await monzoApp.call('POST', `/bank/links/${String(reference)}/complete`, {})).body).toEqual({
      error: 'Monzo did not send an authorisation code back.',
    });
    const forged = await monzoApp.call('POST', `/bank/links/${String(reference)}/complete`, { code: 'forged' });
    expect(forged.status).toBe(502);
    expect(forged.body.error).toMatch(/Monzo request failed with status 400/);
  });
});
