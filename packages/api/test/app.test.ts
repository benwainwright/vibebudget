import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp, ownersReport } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;

beforeEach(async () => {
  t = await createTestApp({ cronSecret: 'cron-secret' });
});

afterEach(async () => {
  await t.close();
});

async function seedBudget() {
  const bills = (await t.call('POST', '/groups', { name: 'Bills' })).body;
  const fun = (await t.call('POST', '/groups', { name: 'Fun' })).body;
  const rent = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
  const power = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Power' })).body;
  const games = (await t.call('POST', '/categories', { groupId: fun.id, name: 'Games' })).body;
  const account = (await t.call('POST', '/accounts', { name: 'Current', type: 'current', startingBalance: 300000 })).body;
  return { bills, fun, rent, power, games, account };
}

describe('auth', () => {
  it('serves health checks without signing in', async () => {
    const response = await t.app.request('/api/health');
    expect(await response.json()).toEqual({ ok: true });
  });

  it('rejects a wrong password', async () => {
    const response = await t.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'nope' }),
    });
    expect(response.status).toBe(401);
  });

  it('requires a session for everything else', async () => {
    expect((await t.app.request('/api/accounts')).status).toBe(401);
    expect((await t.app.request('/api/accounts', { headers: { authorization: 'Bearer junk' } })).status).toBe(401);
    expect((await t.app.request('/api/accounts', { headers: { authorization: 'junk' } })).status).toBe(401);
  });
});

describe('browser caching', () => {
  async function signedIn(app: TestApp) {
    const login = await app.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'secret' }),
    });
    const { token } = (await login.json()) as { token: string };
    return (path: string, etag?: string) =>
      app.app.request(path, { headers: { authorization: `Bearer ${token}`, ...(etag ? { 'if-none-match': etag } : {}) } });
  }

  it('answers "not modified" until the data or the day changes, from the app or the bank alike', async () => {
    const get = await signedIn(t);
    const first = await get('/api/dashboard');
    const etag = first.headers.get('etag') as string;
    expect(first.status).toBe(200);
    expect(first.headers.get('cache-control')).toBe('private, no-cache');
    const unchanged = await get('/api/dashboard', etag);
    expect(unchanged.status).toBe(304);
    expect(await unchanged.text()).toBe('');
    // Looking for schedules keeps its result, which changes nothing shown.
    expect((await get('/api/recurring/suggestions?scope=recent')).status).toBe(200);
    expect((await get('/api/dashboard', etag)).status).toBe(304);

    // A change through the app.
    await t.call('POST', '/groups', { name: 'Bills' });
    const afterChange = await get('/api/dashboard', etag);
    expect(afterChange.status).toBe(200);
    const next = afterChange.headers.get('etag') as string;
    expect(next).not.toBe(etag);

    // One made away from the app's routes, as a sync or a bank's webhook makes it.
    const account = (await t.call('POST', '/accounts', { name: 'Current', type: 'current' })).body;
    const before = (await get('/api/accounts')).headers.get('etag') as string;
    await t.repository.importTransactions(account.id, [{ importId: 'w1', date: '2026-12-14', amount: -500, payee: 'Cafe', memo: '' }]);
    const afterImport = await get('/api/accounts', before);
    expect(afterImport.status).toBe(200);
    const accountsEtag = afterImport.headers.get('etag') as string;

    // A new day.
    t.setNow(new Date('2026-12-15T09:00:00Z'));
    expect((await get('/api/accounts', accountsEtag)).status).toBe(200);
  });

  it('reads payees and their duplicates again only once something they show has changed', async () => {
    const get = await signedIn(t);
    const paths = ['/api/payees', '/api/payees/similar'];
    const etags = async () => Promise.all(paths.map(async (path) => (await get(path)).headers.get('etag') as string));
    const statuses = async (known: string[]) => Promise.all(paths.map(async (path, index) => (await get(path, known[index])).status));
    const account = (await t.call('POST', '/accounts', { name: 'Current', type: 'current' })).body;
    const changes = [
      () => t.repository.importTransactions(account.id, [{ importId: 'p1', date: '2026-12-14', amount: -500, payee: 'Cafe', memo: '' }]),
      () => t.call('PUT', '/payees/tags', { payee: 'Cafe', tags: ['treats'] }),
      () => t.call('POST', '/payees/not-same', { payees: ['Cafe', 'Cafes'] }),
      () => t.call('POST', '/payees/merge', { payees: ['Cafe'], name: 'Coffee', addRules: true }),
    ];
    for (const change of changes) {
      const known = await etags();
      expect(await statuses(known)).toEqual([304, 304]);
      await change();
      expect(await statuses(known)).toEqual([200, 200]);
    }
  });

  it('lets the browser keep only what is read from the database, and only when it was sent', async () => {
    const get = await signedIn(t);
    expect((await get('/api/budget/2026-12')).headers.get('etag')).toMatch(/^W\/"/);
    expect((await get('/api/transactions')).headers.get('etag')).toBeNull();
    expect((await get('/api/budget/2026-13')).headers.get('etag')).toBeNull();
    expect((await t.app.request('/api/dashboard')).headers.get('etag')).toBeNull();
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

    let listed = (await t.call('GET', '/categories')).body;
    expect(listed.groups.map((group: { name: string }) => group.name)).toEqual(['Bills', 'Fun']);
    expect(listed.categories).toHaveLength(3);

    expect((await t.call('PATCH', `/groups/${fun.id}`, { name: 'Wants' })).body.name).toBe('Wants');
    expect((await t.call('PATCH', `/categories/${rent.id}`, { hidden: true, name: 'Mortgage' })).body).toMatchObject({
      hidden: true,
      name: 'Mortgage',
    });
    expect((await t.call('PATCH', `/categories/${games.id}`, { groupId: bills.id })).body.groupId).toBe(bills.id);

    expect((await t.call('DELETE', `/categories/${rent.id}`)).status).toBe(200);
    expect((await t.call('DELETE', `/groups/${bills.id}`)).status).toBe(200);
    listed = (await t.call('GET', '/categories')).body;
    expect(listed.groups.map((group: { name: string }) => group.name)).toEqual(['Wants']);
    expect(listed.categories).toHaveLength(0);
  });

  it('returns 404 for unknown groups and categories', async () => {
    expect((await t.call('POST', '/categories', { groupId: 'missing', name: 'X' })).status).toBe(404);
    expect((await t.call('PATCH', '/groups/missing', { name: 'X' })).status).toBe(404);
    expect((await t.call('DELETE', '/groups/missing')).status).toBe(404);
    expect((await t.call('PATCH', '/categories/missing', { name: 'X' })).status).toBe(404);
    expect((await t.call('PATCH', '/categories/missing', { groupId: 'missing' })).status).toBe(404);
    expect((await t.call('DELETE', '/categories/missing')).status).toBe(404);
  });

  it('rejects malformed JSON', async () => {
    const response = await t.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    expect(response.status).toBe(400);
  });

  it('validates input', async () => {
    const response = await t.call('POST', '/groups', { name: '   ' });
    expect(response.status).toBe(400);
  });
});

describe('budget', () => {
  it('assigns income to categories and tracks spending', async () => {
    const { rent, power, account } = await seedBudget();
    let budget = (await t.call('GET', '/budget/2026-12')).body;
    expect(budget.readyToAssign).toBe(300000);

    await t.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 120000 });
    await t.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 10000 });
    await t.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-05',
      amount: -4000,
      payee: 'Power Co',
      categoryId: power.id,
    });

    budget = (await t.call('GET', '/budget/2026-12')).body;
    expect(budget.readyToAssign).toBe(170000);
    expect(budget.groups[0].categories[1]).toMatchObject({ assigned: 10000, activity: -4000, available: 6000 });

    // Setting an assignment to zero clears it.
    await t.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 0 });
    budget = (await t.call('GET', '/budget/2026-12')).body;
    expect(budget.groups[0].categories[1]).toMatchObject({ assigned: 0, available: -4000 });
  });

  it('lists the transactions a category’s activity is made of, adding up to it', async () => {
    const { rent, power, games, account } = await seedBudget();
    const outside = (await t.call('POST', '/accounts', { name: 'House', type: 'current', onBudget: false })).body;
    const add = async (payee: string, amount: number, date: string, extra: Record<string, unknown> = {}) =>
      (await t.call('POST', '/transactions', { accountId: account.id, date, amount, payee, categoryId: power.id, ...extra })).body;
    const activity = (month: string, id: string = power.id) => t.call('GET', `/budget/${month}/categories/${id}/activity`);

    await add('Before the budget', -100, '2026-11-20');
    await add('Power Co', -4000, '2026-12-05');
    await add('Refund', 500, '2026-12-09');
    await add('Rent', -9000, '2026-12-06', { categoryId: rent.id });
    await add('Next month', -300, '2027-01-02');
    await add('Not on the budget', -200, '2026-12-07', { accountId: outside.id });
    const shop = await add('Big shop', -1000, '2026-12-07');
    await t.call('PUT', `/transactions/${shop.id}/splits`, {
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
    const budget = (await t.call('GET', '/budget/2026-12')).body;
    expect(budget.groups[0].categories[1].activity).toBe(-4200);
    // Budgeting starts this month, so what came before is only part of the opening money.
    expect((await activity('2026-11')).body).toEqual([]);
    expect((await activity('2026-12', games.id)).body).toHaveLength(1);
    expect((await activity('2026-12', 'missing')).status).toBe(404);
  });

  it('moves money between categories', async () => {
    const { rent, games } = await seedBudget();
    await t.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 100000 });
    const moved = await t.call('POST', '/budget/2026-12/move', {
      fromCategoryId: rent.id,
      toCategoryId: games.id,
      amount: 2500,
    });
    expect(moved.status).toBe(200);
    const budget = (await t.call('GET', '/budget/2026-12')).body;
    expect(budget.groups[0].categories[0].assigned).toBe(97500);
    expect(budget.groups[1].categories[0].assigned).toBe(2500);
  });

  it('puts a month’s assigned money back in Ready to Assign', async () => {
    const { rent, power } = await seedBudget();
    await t.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 100000 });
    await t.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 5000 });
    await t.call('PUT', `/budget/2027-01/categories/${rent.id}`, { amount: 1000 });
    expect((await t.call('POST', '/budget/2026-12/reset')).status).toBe(200);
    expect((await t.call('GET', '/budget/2026-12')).body.assigned).toBe(0);
    // Other months keep theirs.
    expect((await t.call('GET', '/budget/2027-01')).body.assigned).toBe(1000);
  });

  it('leaves nothing available: unspent money goes back to Ready to Assign, and overspending comes out of it', async () => {
    const { rent, power, account } = await seedBudget();
    await t.call('PUT', `/budget/2026-11/categories/${power.id}`, { amount: 2000 });
    await t.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 100000 });
    await t.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 5000 });
    await t.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-05',
      amount: -30000,
      payee: 'Landlord',
      categoryId: rent.id,
    });
    await t.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-06',
      amount: -9000,
      payee: 'Power Co',
      categoryId: power.id,
    });
    const before = (await t.call('GET', '/budget/2026-12')).body;
    expect((await t.call('POST', '/budget/2026-12/reset-available')).status).toBe(200);
    const after = (await t.call('GET', '/budget/2026-12')).body;
    const lines = after.groups.flatMap((group: { categories: { name: string }[] }) => group.categories);
    // Rent keeps the £300 it spent. Power gets the £20 it overspent.
    expect(lines.find((line: { name: string }) => line.name === 'Rent')).toMatchObject({ assigned: 30000, available: 0 });
    expect(lines.find((line: { name: string }) => line.name === 'Power')).toMatchObject({ assigned: 7000, available: 0 });
    expect(after.available).toBe(0);
    expect(after.readyToAssign).toBe(before.readyToAssign + 70000 - 2000);
    // The overspending is covered, so it doesn't come out of next month as well.
    const next = (await t.call('GET', '/budget/2027-01')).body;
    expect(next).toMatchObject({ overspentLastMonth: 0, readyToAssign: after.readyToAssign });
  });

  it('moves money to and from Ready to Assign', async () => {
    const { rent } = await seedBudget();
    await t.call('POST', '/budget/2026-12/move', { fromCategoryId: INCOME_CATEGORY_ID, toCategoryId: rent.id, amount: 5000 });
    let budget = (await t.call('GET', '/budget/2026-12')).body;
    expect(budget.groups[0].categories[0].assigned).toBe(5000);
    expect(budget.readyToAssign).toBe(295000);
    await t.call('POST', '/budget/2026-12/move', { fromCategoryId: rent.id, toCategoryId: INCOME_CATEGORY_ID, amount: 2000 });
    budget = (await t.call('GET', '/budget/2026-12')).body;
    expect(budget.readyToAssign).toBe(297000);
    // Nothing moves when either side doesn't exist.
    expect((await t.call('POST', '/budget/2026-12/move', { fromCategoryId: rent.id, toCategoryId: 'missing', amount: 100 })).status).toBe(
      404,
    );
    expect((await t.call('GET', '/budget/2026-12')).body.groups[0].categories[0].assigned).toBe(3000);
    // Only money that's there can move.
    const tooMuch = await t.call('POST', '/budget/2026-12/move', {
      fromCategoryId: rent.id,
      toCategoryId: INCOME_CATEGORY_ID,
      amount: 5000,
    });
    expect(tooMuch).toMatchObject({ status: 400, body: { error: 'Rent only has £30.00 to move' } });
    const more = await t.call('POST', '/budget/2026-12/move', {
      fromCategoryId: INCOME_CATEGORY_ID,
      toCategoryId: rent.id,
      amount: 9_999_999,
    });
    expect(more.body.error).toBe('Ready to Assign only has £2,970.00 to move');
    expect((await t.call('GET', '/budget/2026-12')).body.groups[0].categories[0].assigned).toBe(3000);
  });

  it('lists a category’s transactions, split ones included', async () => {
    const { rent, power, account } = await seedBudget();
    const spend = async (payee: string, categoryId: string | null) =>
      (await t.call('POST', '/transactions', { accountId: account.id, date: '2026-12-05', amount: -3000, payee, categoryId })).body;
    await spend('Landlord', rent.id);
    await spend('Power Co', power.id);
    const shop = await spend('Shop', null);
    await t.call('PUT', `/transactions/${shop.id}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1000 },
        { categoryId: power.id, amount: -2000 },
      ],
    });
    const payees = async (category: string) =>
      (await t.call('GET', `/transactions?q=${encodeURIComponent(`category = ${category} and month = 2026-12`)}`)).body.items.map(
        (item: { payee: string }) => item.payee,
      );
    expect(await payees('Rent')).toEqual(expect.arrayContaining(['Landlord', 'Shop']));
    expect(await payees('Rent')).toHaveLength(2);
    expect(await payees('Power')).toEqual(expect.arrayContaining(['Power Co', 'Shop']));
  });

  it('refuses to assign to reserved or unknown categories', async () => {
    expect((await t.call('PUT', `/budget/2026-12/categories/${INCOME_CATEGORY_ID}`, { amount: 1 })).status).toBe(400);
    expect((await t.call('PUT', '/budget/2026-12/categories/missing', { amount: 1 })).status).toBe(404);
    expect((await t.call('GET', '/budget/2026-13')).status).toBe(400);
  });

  it('leaves off-budget accounts out of the budget', async () => {
    await t.call('POST', '/accounts', { name: 'Pension', type: 'savings', onBudget: false, startingBalance: 999 });
    expect((await t.call('GET', '/budget/2026-12')).body.readyToAssign).toBe(0);
  });
});

describe('accounts', () => {
  it('creates accounts with a starting balance and computes balances', async () => {
    const created = await t.call('POST', '/accounts', {
      name: 'Joint',
      type: 'current',
      startingBalance: 12345,
      startingDate: '2026-11-30',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Joint', balance: 12345, bank: null, currency: 'GBP' });
    const transactions = (await t.call('GET', `/transactions?accountId=${created.body.id}`)).body.items;
    expect(transactions).toEqual([
      expect.objectContaining({ date: '2026-11-30', payee: 'Starting balance', categoryId: INCOME_CATEGORY_ID }),
    ]);

    const empty = (await t.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
    expect(empty.balance).toBe(0);
    expect((await t.call('GET', `/transactions?accountId=${empty.id}`)).body.items).toEqual([]);
  });

  it('updates and deletes accounts', async () => {
    const account = (await t.call('POST', '/accounts', { name: 'Old', type: 'current' })).body;
    const updated = await t.call('PATCH', `/accounts/${account.id}`, { name: 'New', closed: true });
    expect(updated.body).toMatchObject({ name: 'New', closed: true });
    expect((await t.call('GET', '/accounts')).body).toHaveLength(1);
    expect((await t.call('DELETE', `/accounts/${account.id}`)).status).toBe(200);
    expect((await t.call('GET', '/accounts')).body).toEqual([]);
    expect((await t.call('PATCH', `/accounts/${account.id}`, { name: 'X' })).status).toBe(404);
    expect((await t.call('DELETE', `/accounts/${account.id}`)).status).toBe(404);
  });
});

describe('transactions', () => {
  it('creates, filters, updates and deletes transactions', async () => {
    const { account, rent } = await seedBudget();
    const created = await t.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-11-02',
      amount: -500,
      payee: 'Shop',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ categoryId: null, source: 'manual', memo: '' });

    expect((await t.call('GET', `/transactions?q=${encodeURIComponent('month = 2026-11')}`)).body.items).toHaveLength(1);
    expect((await t.call('GET', '/transactions?uncategorised=true')).body.items).toHaveLength(1);
    expect((await t.call('GET', '/transactions?uncategorised=false')).body.items).toHaveLength(2);

    const updated = await t.call('PATCH', `/transactions/${created.body.id}`, { categoryId: rent.id, memo: 'note' });
    expect(updated.body).toMatchObject({ categoryId: rent.id, memo: 'note' });
    // A transfer needs the account the money goes to.
    const transfer = await t.call('PATCH', `/transactions/${created.body.id}`, { categoryId: TRANSFER_CATEGORY_ID });
    expect(transfer.status).toBe(400);
    expect(transfer.body.error).toMatch(/account a transfer goes to/);
    const noAccount = await t.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-11-03',
      amount: -1,
      categoryId: TRANSFER_CATEGORY_ID,
    });
    expect(noAccount.status).toBe(400);

    expect((await t.call('DELETE', `/transactions/${created.body.id}`)).status).toBe(200);
    expect((await t.call('DELETE', `/transactions/${created.body.id}`)).status).toBe(404);
    expect((await t.call('PATCH', `/transactions/${created.body.id}`, { memo: 'x' })).status).toBe(404);
  });

  it('searches transactions with a query, together with other filters', async () => {
    const { rent, power, account } = await seedBudget();
    const spend = async (payee: string, amount: number, categoryId: string | null) =>
      (await t.call('POST', '/transactions', { accountId: account.id, date: '2026-12-05', amount, payee, categoryId })).body;
    await spend('Landlord', -90000, rent.id);
    await spend('Power Co', -3000, power.id);
    const shop = await spend('Shop', -3000, null);
    await t.call('PUT', `/transactions/${shop.id}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1000 },
        { categoryId: power.id, amount: -2000 },
      ],
    });
    await spend('Employer', 200000, INCOME_CATEGORY_ID);
    const search = async (q: string, extra = '') =>
      (await t.call('GET', `/transactions?q=${encodeURIComponent(q)}${extra}`)).body.items?.map((item: { payee: string }) => item.payee);
    expect(await search('category = power')).toEqual(expect.arrayContaining(['Power Co', 'Shop']));
    expect(await search('category = power')).toHaveLength(2);
    expect(await search('(amount < 50 or payee ~ land) and not category = power')).toEqual(['Landlord']);
    expect(await search('category = "Ready to Assign" and account = current and payee != "starting balance"')).toEqual(['Employer']);
    expect(await search('direction = out', `&accountId=${account.id}&limit=1`)).toHaveLength(1);
    expect(await search('nothing like this')).toEqual([]);
    expect(await search('')).toHaveLength(5); // With the starting balance.
    // Its own order wins over the page's, and on its own it finds everything.
    expect(await search('direction = out order by amount desc', '&sort=payee&order=asc')).toEqual(['Shop', 'Power Co', 'Landlord']);
    expect(await search('order by payee')).toHaveLength(5);
    expect(await search('split = yes and payee = shop')).toEqual(['Shop']);
    const bad = await t.call('GET', `/transactions?q=${encodeURIComponent('amount > lots')}`);
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('Expected an amount for amount, like 12.50');
  });

  it('pages through transactions newest first, with stable cursors', async () => {
    const account = (await t.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
    for (const [date, payee] of [
      ['2026-12-01', 'a'],
      ['2026-12-03', 'b'],
      ['2026-12-02', 'c'],
      ['2026-12-03', 'd'],
      ['2026-12-02', 'e'],
    ]) {
      await t.call('POST', '/transactions', { accountId: account.id, date, amount: -100, payee });
    }
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: { items: { payee: string }[]; nextCursor: string | null } = (
        await t.call('GET', `/transactions?limit=2${cursor ? `&cursor=${cursor}` : ''}`)
      ).body;
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items.map((transaction: { payee: string }) => transaction.payee));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(['d', 'b', 'e', 'c', 'a']);

    const all = (await t.call('GET', '/transactions')).body;
    expect(all.nextCursor).toBeNull();
    expect((await t.call('GET', '/transactions?limit=0')).status).toBe(400);
    expect((await t.call('GET', '/transactions?limit=x')).status).toBe(400);
    expect((await t.call('GET', '/transactions?cursor=junk')).body).toEqual({ error: 'That page link is no longer valid' });
    const notArray = Buffer.from(JSON.stringify({ a: 1 })).toString('base64url');
    expect((await t.call('GET', `/transactions?cursor=${notArray}`)).status).toBe(400);
  });

  it('makes transactions uncategorised when their category is deleted', async () => {
    const { account, rent } = await seedBudget();
    const created = (await t.call('POST', '/transactions', { accountId: account.id, date: '2026-12-01', amount: -1, categoryId: rent.id }))
      .body;
    await t.call('DELETE', `/categories/${rent.id}`);
    const [transaction] = (await t.call('GET', '/transactions?uncategorised=true')).body.items;
    expect(transaction.id).toBe(created.id);
  });

  it('rejects unknown accounts and categories', async () => {
    const { account } = await seedBudget();
    expect((await t.call('POST', '/transactions', { accountId: 'missing', date: '2026-12-01', amount: 1 })).status).toBe(404);
    expect((await t.call('POST', '/transactions', { accountId: account.id, date: '2026-12-01', amount: 1, categoryId: 'x' })).status).toBe(
      404,
    );
  });
});

/** Follows the bank's consent page back to the app, returning the callback URL. */
async function approveAtBank(link: string, query = '') {
  const url = new URL(link);
  const bank = url.hostname === 'eb.test' ? t.enableBankingMock : t.mockBank;
  const consent = await bank.request(`${url.pathname}${query}`);
  return new URL(consent.headers.get('location') as string);
}

const journeys = [
  {
    provider: 'enablebanking',
    institutionId: 'GB:Mock Bank',
    accountName: 'Mock Bank Current Account ••4321',
    mock: () => t.enableBankingMock,
    complete: (callback: URL) => ({ reference: callback.searchParams.get('state'), body: { code: callback.searchParams.get('code') } }),
  },
  {
    provider: 'gocardless',
    institutionId: 'MOCK_BANK',
    accountName: 'Mock Bank Current Account ••5678',
    mock: () => t.mockBank,
    complete: (callback: URL) => ({ reference: callback.searchParams.get('ref'), body: {} }),
  },
] as const;

describe('bank linking', () => {
  it('reports which providers are set up, the default first', async () => {
    expect((await t.call('GET', '/bank/status')).body).toEqual({ enabled: true, providers: ['enablebanking', 'gocardless'] });
  });

  for (const journey of journeys) {
    it(`links a bank through ${journey.provider}, imports its history and syncs new transactions`, async () => {
      const institutions = (await t.call('GET', `/bank/institutions?country=gb&provider=${journey.provider}`)).body;
      expect(institutions).toEqual([{ id: journey.institutionId, name: 'Mock Bank', logo: '' }]);

      const started = await t.call('POST', '/bank/links', {
        institutionId: journey.institutionId,
        redirectOrigin: 'http://localhost:5173',
        provider: journey.provider,
      });
      expect(started.status).toBe(201);

      // The user approves access at their bank, which redirects back to the app.
      const callback = await approveAtBank(started.body.link);
      expect(callback.pathname).toBe('/bank/callback');
      const { reference, body } = journey.complete(callback);
      const completed = await t.call('POST', `/bank/links/${reference}/complete`, body);
      expect(completed.body.accountIds).toHaveLength(1);
      const accountId = completed.body.accountIds[0];

      const [account] = (await t.call('GET', '/accounts')).body;
      expect(account).toMatchObject({
        name: journey.accountName,
        balance: 173281,
        bank: { institutionName: 'Mock Bank', lastSyncedAt: '2026-12-14T12:00:00.000Z' },
      });
      expect(account.bank.accessExpiresAt).toMatch(/^2027-0[36]-1\dT12:00:00.000Z$/);
      // Four booked transactions and the starting balance; pending ones wait until they book.
      expect((await t.call('GET', '/transactions')).body.items).toHaveLength(5);

      // Categorise the salary as income; future payments from the same payee follow suit.
      const salary = (await t.call('GET', '/transactions')).body.items.find(
        (transaction: { payee: string }) => transaction.payee === 'ACME Payroll',
      );
      await t.call('PATCH', `/transactions/${salary.id}`, { categoryId: INCOME_CATEGORY_ID });

      await journey.mock().request('/mock/transactions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ amount: '100.00', name: 'ACME Payroll', date: '2026-12-14' }),
      });
      t.setNow(new Date('2026-12-15T06:00:00Z'));
      const synced = await t.call('POST', `/accounts/${accountId}/sync`);
      // The payee is remembered as income, so this counts as new income.
      expect(synced.body).toEqual({
        accountId,
        imported: 1,
        income: [{ date: '2026-12-14', payee: 'ACME Payroll', amount: 10000 }],
      });

      const all = await t.call('POST', '/bank/sync');
      expect(all.body.results).toEqual([{ accountId, imported: 0 }]);

      const bonus = (await t.call('GET', '/transactions')).body.items.find(
        (transaction: { amount: number }) => transaction.amount === 10000,
      );
      expect(bonus.categoryId).toBe(INCOME_CATEGORY_ID);
      expect((await t.call('GET', '/accounts')).body[0].balance).toBe(183281);
    });
  }

  it('links through the default provider when none is named', async () => {
    const started = await t.call('POST', '/bank/links', { institutionId: 'GB:Mock Bank', redirectOrigin: 'http://x.test' });
    expect(new URL(started.body.link).hostname).toBe('eb.test');
    expect((await t.call('GET', '/bank/institutions?country=GB')).body[0].id).toBe('GB:Mock Bank');
  });

  it('runs the daily sync from Vercel Cron with the cron secret', async () => {
    expect((await t.app.request('/api/cron/sync')).status).toBe(403);
    expect((await t.app.request('/api/cron/sync', { headers: { authorization: 'Bearer wrong' } })).status).toBe(403);
    const response = await t.app.request('/api/cron/sync', { headers: { authorization: 'Bearer cron-secret' } });
    // With no account that has pots, the pot sync has nothing to do.
    expect(await ownersReport(response)).toEqual({ results: [], pots: { live: false, plan: null, made: [] }, webhooks: [], warned: [] });
  });

  it('reports a GoCardless link the user did not finish', async () => {
    const started = await t.call('POST', '/bank/links', {
      institutionId: 'MOCK_BANK',
      redirectOrigin: 'http://x.test',
      provider: 'gocardless',
    });
    expect(started.status).toBe(201);
    const link = await t.repository['db'].query.bankLinks.findFirst();
    const completed = await t.call('POST', `/bank/links/${link?.id}/complete`, {});
    expect(completed).toEqual({ status: 400, body: { error: 'The bank did not finish linking (status CR).' } });
    expect((await t.repository.getBankLink(link!.id)).status).toBe('failed');
  });

  it('reports an Enable Banking link the user refused', async () => {
    const started = await t.call('POST', '/bank/links', { institutionId: 'GB:Mock Bank', redirectOrigin: 'http://x.test' });
    const callback = await approveAtBank(started.body.link, '?deny=1');
    expect(callback.searchParams.get('error')).toBe('access_denied');
    const reference = callback.searchParams.get('state');
    const completed = await t.call('POST', `/bank/links/${reference}/complete`, {});
    expect(completed).toEqual({ status: 400, body: { error: 'The bank did not send an authorisation code back.' } });
    const badCode = await t.call('POST', `/bank/links/${reference}/complete`, { code: 'forged' });
    expect(badCode.status).toBe(502);
  });

  it('returns 404 for unknown links and accounts, and errors for unknown banks', async () => {
    expect((await t.call('POST', '/bank/links/missing/complete', {})).status).toBe(404);
    expect((await t.call('POST', '/accounts/missing/sync')).status).toBe(404);
    const gocardless = await t.call('POST', '/bank/links', {
      institutionId: 'NOPE',
      redirectOrigin: 'http://x.test',
      provider: 'gocardless',
    });
    expect(gocardless.status).toBe(502);
    expect((await t.call('POST', '/bank/links', { institutionId: 'NOPE', redirectOrigin: 'http://x.test' })).body).toEqual({
      error: 'Unknown bank "NOPE"',
    });
    expect((await t.call('POST', '/bank/links', { institutionId: 'GB:Nope', redirectOrigin: 'http://x.test' })).body).toEqual({
      error: 'Unknown bank "Nope"',
    });
  });

  it('turns unexpected errors into a 500', async () => {
    vi.spyOn(t.repository, 'listAccounts').mockRejectedValueOnce(new Error('boom'));
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    expect(await t.call('GET', '/accounts')).toEqual({ status: 500, body: { error: 'Something went wrong' } });
  });
});

describe('with one provider or none', () => {
  it('explains that bank syncing is off', async () => {
    const app = await createTestApp({ providers: [] });
    expect((await app.call('GET', '/bank/status')).body).toEqual({ enabled: false, providers: [] });
    const response = await app.call('GET', '/bank/institutions?country=GB');
    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/MONZO_CLIENT_ID/);
    await app.close();
  });

  it('refuses a provider that is not set up', async () => {
    const app = await createTestApp({ providers: ['gocardless'] });
    const response = await app.call('GET', '/bank/institutions?country=GB&provider=enablebanking');
    expect(response.body).toEqual({ error: 'Bank syncing through enablebanking is not set up.' });
    await app.close();
  });

  it('skips the cron sync', async () => {
    const app = await createTestApp({ providers: [], cronSecret: 'c' });
    const response = await app.app.request('/api/cron/sync', { headers: { authorization: 'Bearer c' } });
    expect(await ownersReport(response)).toEqual({ results: [] });
    await app.close();
  });
});

describe('Monzo', () => {
  let m: TestApp;
  beforeEach(async () => {
    m = await createTestApp({ providers: ['monzo'] });
  });
  afterEach(async () => {
    await m.close();
  });

  /** Signs in at Monzo's (mock) page and follows the redirect back to the app. */
  async function signInAtMonzo(link: string, query = '') {
    const url = new URL(link);
    const response = await m.monzoMock.request(`${url.pathname}${url.search}${query}`);
    return new URL(response.headers.get('location') as string);
  }

  async function link() {
    const started = await m.call('POST', '/bank/links', { institutionId: 'monzo', redirectOrigin: 'http://localhost:5173' });
    expect(started.status).toBe(201);
    const url = new URL(started.body.link);
    expect(url.origin + url.pathname).toBe('http://monzo.test/auth');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5173/bank/callback');
    const callback = await signInAtMonzo(started.body.link);
    const reference = callback.searchParams.get('state') as string;
    const code = callback.searchParams.get('code');

    // Monzo won't share data until the app is approved in the Monzo app.
    const pending = await m.call('POST', `/bank/links/${reference}/complete`, { code });
    expect(pending).toEqual({
      status: 409,
      body: {
        error: 'Open the Monzo app and allow access to your account, then press Continue.',
        code: 'approval_pending',
      },
    });
    expect((await m.repository.getBankLink(reference)).status).toBe('pending');
    // After approving, the same request works: the code was already exchanged.
    const completed = await m.call('POST', `/bank/links/${reference}/complete`, { code });
    expect(completed.status).toBe(200);
    return { reference, accountIds: completed.body.accountIds as string[] };
  }

  it('lists Monzo for the UK only', async () => {
    expect((await m.call('GET', '/bank/status')).body).toEqual({ enabled: true, providers: ['monzo'] });
    expect((await m.call('GET', '/bank/institutions?country=GB')).body).toEqual([{ id: 'monzo', name: 'Monzo', logo: '' }]);
    expect((await m.call('GET', '/bank/institutions?country=DE')).body).toEqual([]);
    expect((await m.call('POST', '/bank/links', { institutionId: 'barclays', redirectOrigin: 'http://x.test' })).body).toEqual({
      error: 'Unknown bank "barclays"',
    });
  });

  it('links Monzo, imports its history and keeps its tokens encrypted', async () => {
    const { reference, accountIds } = await link();
    // The closed account is left out.
    expect(accountIds).toHaveLength(1);
    const [account, ...pots] = (await m.call('GET', '/accounts')).body;
    expect(account).toMatchObject({
      name: 'Monzo Current Account ••1234',
      // Without its pots; the pending coffee isn't counted yet.
      balance: 120790,
      pot: null,
      bank: {
        provider: 'monzo',
        institutionName: 'Monzo',
        status: 'linked',
        accessExpiresAt: '2027-03-14T12:00:00.000Z',
      },
    });
    // Each pot is an account of its own, the money moved into it a transfer. A deleted pot nothing moved through gets none.
    // Pots made in the same instant can come in either order.
    expect(pots.sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name))).toEqual([
      expect.objectContaining({ name: 'Bills', balance: 0, pot: { accountId: account.id, potId: 'pot_mock_bills', spentOn: null } }),
      expect.objectContaining({
        name: 'Holiday',
        type: 'savings',
        balance: 10000,
        bankBalance: 10000,
        pot: { accountId: account.id, potId: 'pot_mock_holiday', spentOn: null },
      }),
      expect.objectContaining({ name: 'Later', balance: 0, pot: { accountId: account.id, potId: 'pot_mock_later', spentOn: null } }),
    ]);
    const payees = (await m.call('GET', `/transactions?accountId=${account.id}`)).body.items.map(
      (transaction: { payee: string }) => transaction.payee,
    );
    expect(payees.sort()).toEqual(['ACME Payroll', 'Grocer & Co', 'Landlord Ltd', 'Starting balance', 'Transfer']);
    expect((await m.repository.getBankLink(reference)).requisitionId).toBe('user_mock');
    const stored = await m.repository.getBankToken(reference);
    expect(stored).not.toContain('access_');
  });

  it('syncs new transactions, refreshing the access token when it expires', async () => {
    const { accountIds } = await link();
    await m.monzoMock.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '-7.50', name: 'Cinema', date: '2026-12-15' }),
    });
    // Access tokens last six hours.
    m.setNow(new Date('2026-12-15T19:00:00Z'));
    expect((await m.call('POST', `/accounts/${accountIds[0]}/sync`)).body).toEqual({ accountId: accountIds[0], imported: 1 });
  });

  it('imports a large history in batches, skipping what it already has', async () => {
    const { accountIds } = await link();
    const history = Array.from({ length: 12000 }, (_, n) => ({
      importId: `bulk_${n}`,
      date: '2026-01-01',
      amount: -100,
      payee: `Shop ${n}`,
      memo: '',
    }));
    expect(await m.repository.importTransactions(accountIds[0] as string, history)).toBe(12000);
    expect(await m.repository.importTransactions(accountIds[0] as string, history)).toBe(0);
  });

  it('asks you to reconnect when Monzo stops sharing data, and reconnects the same account', async () => {
    const { accountIds } = await link();
    await m.monzoMock.request('/mock/expire', { method: 'POST' });
    const failed = await m.call('POST', `/accounts/${accountIds[0]}/sync`);
    expect(failed.status).toBe(409);
    expect(failed.body.code).toBe('reconnect_required');
    expect((await m.call('GET', '/accounts')).body[0].bank.status).toBe('expired');
    expect((await m.call('POST', '/bank/sync')).body.results[0].error).toMatch(/re-approve access every 90 days/);

    const again = await link();
    expect(again.accountIds).toEqual(accountIds);
    const [account] = (await m.call('GET', '/accounts')).body;
    expect(account.bank.status).toBe('linked');
    // Four from the bank, and the move into the holiday pot on both sides.
    expect((await m.call('GET', '/transactions')).body.items).toHaveLength(6);
  });

  it('reports a Monzo sign-in the user refused', async () => {
    const started = await m.call('POST', '/bank/links', { institutionId: 'monzo', redirectOrigin: 'http://x.test' });
    const callback = await signInAtMonzo(started.body.link, '&deny=1');
    expect(callback.searchParams.get('error')).toBe('access_denied');
    const reference = callback.searchParams.get('state');
    expect((await m.call('POST', `/bank/links/${reference}/complete`, {})).body).toEqual({
      error: 'Monzo did not send an authorisation code back.',
    });
    const forged = await m.call('POST', `/bank/links/${reference}/complete`, { code: 'forged' });
    expect(forged.status).toBe(502);
    expect(forged.body.error).toMatch(/Monzo request failed with status 400/);
  });
});
