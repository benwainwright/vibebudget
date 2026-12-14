import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from './helpers.ts';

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
    const transactions = (await t.call('GET', `/transactions?accountId=${created.body.id}`)).body;
    expect(transactions).toEqual([
      expect.objectContaining({ date: '2026-11-30', payee: 'Starting balance', categoryId: INCOME_CATEGORY_ID }),
    ]);

    const empty = (await t.call('POST', '/accounts', { name: 'Cash', type: 'cash' })).body;
    expect(empty.balance).toBe(0);
    expect((await t.call('GET', `/transactions?accountId=${empty.id}`)).body).toEqual([]);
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

    expect((await t.call('GET', '/transactions?month=2026-11')).body).toHaveLength(1);
    expect((await t.call('GET', '/transactions?uncategorised=true')).body).toHaveLength(1);
    expect((await t.call('GET', '/transactions?uncategorised=false')).body).toHaveLength(2);

    const updated = await t.call('PATCH', `/transactions/${created.body.id}`, { categoryId: rent.id, memo: 'note' });
    expect(updated.body).toMatchObject({ categoryId: rent.id, memo: 'note' });
    const transfer = await t.call('PATCH', `/transactions/${created.body.id}`, { categoryId: TRANSFER_CATEGORY_ID });
    expect(transfer.body.categoryId).toBe(TRANSFER_CATEGORY_ID);

    expect((await t.call('DELETE', `/transactions/${created.body.id}`)).status).toBe(200);
    expect((await t.call('DELETE', `/transactions/${created.body.id}`)).status).toBe(404);
    expect((await t.call('PATCH', `/transactions/${created.body.id}`, { memo: 'x' })).status).toBe(404);
  });

  it('makes transactions uncategorised when their category is deleted', async () => {
    const { account, rent } = await seedBudget();
    const created = (
      await t.call('POST', '/transactions', { accountId: account.id, date: '2026-12-01', amount: -1, categoryId: rent.id })
    ).body;
    await t.call('DELETE', `/categories/${rent.id}`);
    const [transaction] = (await t.call('GET', '/transactions?uncategorised=true')).body;
    expect(transaction.id).toBe(created.id);
  });

  it('rejects unknown accounts and categories', async () => {
    const { account } = await seedBudget();
    expect((await t.call('POST', '/transactions', { accountId: 'missing', date: '2026-12-01', amount: 1 })).status).toBe(
      404,
    );
    expect(
      (await t.call('POST', '/transactions', { accountId: account.id, date: '2026-12-01', amount: 1, categoryId: 'x' }))
        .status,
    ).toBe(404);
  });
});

describe('bank linking', () => {
  it('links a bank, imports its history and syncs new transactions', async () => {
    expect((await t.call('GET', '/bank/status')).body).toEqual({ enabled: true });
    const institutions = (await t.call('GET', '/bank/institutions?country=gb')).body;
    expect(institutions).toEqual([expect.objectContaining({ id: 'MOCK_BANK', name: 'Mock Bank' })]);

    const started = await t.call('POST', '/bank/links', {
      institutionId: 'MOCK_BANK',
      redirectOrigin: 'http://localhost:5173',
    });
    expect(started.status).toBe(201);

    // The user approves access at their bank, which redirects back to the app.
    const consent = await t.mockBank.request(new URL(started.body.link).pathname);
    const redirect = new URL(consent.headers.get('location') as string);
    expect(redirect.pathname).toBe('/bank/callback');

    const completed = await t.call('POST', `/bank/links/${redirect.searchParams.get('ref')}/complete`);
    expect(completed.body.accountIds).toHaveLength(1);
    const accountId = completed.body.accountIds[0];

    const [account] = (await t.call('GET', '/accounts')).body;
    expect(account).toMatchObject({
      name: 'Mock Bank Current Account ••5678',
      balance: 173281,
      bank: { institutionName: 'Mock Bank', lastSyncedAt: '2026-12-14T12:00:00.000Z' },
    });
    expect(account.bank.accessExpiresAt).toBe('2027-03-14T12:00:00.000Z');
    expect((await t.call('GET', '/transactions')).body).toHaveLength(5);

    // Categorise the salary as income; future payments from the same payee follow suit.
    const salary = (await t.call('GET', '/transactions')).body.find(
      (transaction: { payee: string }) => transaction.payee === 'ACME Payroll',
    );
    await t.call('PATCH', `/transactions/${salary.id}`, { categoryId: INCOME_CATEGORY_ID });

    await t.mockBank.request('/mock/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: '100.00', name: 'ACME Payroll', date: '2026-12-14' }),
    });
    t.setNow(new Date('2026-12-15T06:00:00Z'));
    const synced = await t.call('POST', `/accounts/${accountId}/sync`);
    expect(synced.body).toEqual({ accountId, imported: 1 });

    const all = await t.call('POST', '/bank/sync');
    expect(all.body.results).toEqual([{ accountId, imported: 0 }]);

    const bonus = (await t.call('GET', '/transactions')).body.find(
      (transaction: { amount: number }) => transaction.amount === 10000,
    );
    expect(bonus.categoryId).toBe(INCOME_CATEGORY_ID);
    expect((await t.call('GET', '/accounts')).body[0].balance).toBe(183281);
  });

  it('runs the daily sync from Vercel Cron with the cron secret', async () => {
    expect((await t.app.request('/api/cron/sync')).status).toBe(403);
    expect((await t.app.request('/api/cron/sync', { headers: { authorization: 'Bearer wrong' } })).status).toBe(403);
    const response = await t.app.request('/api/cron/sync', { headers: { authorization: 'Bearer cron-secret' } });
    expect(await response.json()).toEqual({ results: [] });
  });

  it('reports a bank link the user did not finish', async () => {
    const started = await t.call('POST', '/bank/links', { institutionId: 'MOCK_BANK', redirectOrigin: 'http://x.test' });
    const links = await t.repository.getBankLink(
      (await t.repository['db'].query.bankLinks.findFirst())?.id as string,
    );
    expect(started.status).toBe(201);
    const completed = await t.call('POST', `/bank/links/${links.id}/complete`);
    expect(completed).toEqual({ status: 400, body: { error: 'The bank did not finish linking (status CR).' } });
    expect((await t.repository.getBankLink(links.id)).status).toBe('failed');
  });

  it('returns 404 for unknown links and accounts, and 502 for bank errors', async () => {
    expect((await t.call('POST', '/bank/links/missing/complete')).status).toBe(404);
    expect((await t.call('POST', '/accounts/missing/sync')).status).toBe(404);
    const failed = await t.call('POST', '/bank/links', { institutionId: 'NOPE', redirectOrigin: 'http://x.test' });
    expect(failed.status).toBe(502);
  });

  it('turns unexpected errors into a 500', async () => {
    vi.spyOn(t.repository, 'listAccounts').mockRejectedValueOnce(new Error('boom'));
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    expect(await t.call('GET', '/accounts')).toEqual({ status: 500, body: { error: 'Something went wrong' } });
  });
});

describe('without GoCardless configured', () => {
  it('explains that bank syncing is off', async () => {
    const app = await createTestApp({ gocardless: false });
    expect((await app.call('GET', '/bank/status')).body).toEqual({ enabled: false });
    const response = await app.call('GET', '/bank/institutions?country=GB');
    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/GOCARDLESS_SECRET_ID/);
    await app.close();
  });

  it('skips the cron sync', async () => {
    const app = await createTestApp({ gocardless: false, cronSecret: 'c' });
    const response = await app.app.request('/api/cron/sync', { headers: { authorization: 'Bearer c' } });
    expect(await response.json()).toEqual({ results: [] });
    await app.close();
  });
});
