import { gzipSync } from 'node:zlib';
import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EXPORT_FORMAT, EXPORT_VERSION } from '../src/data-transfer.ts';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;

beforeEach(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  await t.close();
});

/** Links the Enable Banking mock bank, returning the new account's id. */
async function linkBank() {
  const started = await t.call('POST', '/bank/links', {
    institutionId: 'GB:Mock Bank',
    redirectOrigin: 'http://localhost:5173',
    provider: 'enablebanking',
  });
  const url = new URL(started.body.link);
  const consent = await t.enableBankingMock.request(url.pathname);
  const callback = new URL(consent.headers.get('location') as string);
  const completed = await t.call('POST', `/bank/links/${callback.searchParams.get('state')}/complete`, {
    code: callback.searchParams.get('code'),
  });
  return completed.body.accountIds[0] as string;
}

const send = (body: string | Buffer, type = 'application/json') =>
  t.app.request('/api/import', { method: 'POST', headers: { authorization: `Bearer ${tokenOf()}`, 'content-type': type }, body });
let token = '';
const tokenOf = () => token;

async function signIn() {
  const login = await t.app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'secret' }),
  });
  token = ((await login.json()) as { token: string }).token;
}

describe('exporting and importing', () => {
  it('puts back everything from an export, and relinking the bank brings in nothing twice', async () => {
    await signIn();
    const bankAccount = await linkBank();
    const cash = (await t.call('POST', '/accounts', { name: 'Cash', type: 'cash', onBudget: true, startingBalance: 0 })).body.id;
    const group = (await t.call('POST', '/groups', { name: 'Bills' })).body;
    const rent = (await t.call('POST', '/categories', { groupId: group.id, name: 'Rent' })).body;
    await t.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 50000 });
    await t.call('PUT', `/budget/2026-12/categories/${rent.id}/target`, { amount: 60000 });
    const conditions = [{ type: 'text', field: 'payee', operator: 'contains', value: 'landlord' }];
    await t.call('POST', '/rules', { name: 'Rent', conditions, categoryId: rent.id });
    await t.call('POST', '/recurring', {
      name: 'Rent',
      frequency: 'monthly',
      categoryId: rent.id,
      conditions,
      amount: -50000,
      anchorDate: '2026-12-01',
    });
    const atm = (
      await t.call('POST', '/transactions', {
        accountId: bankAccount,
        date: '2026-12-10',
        amount: -2000,
        payee: 'ATM',
        note: 'Float',
        tags: ['cash'],
      })
    ).body;
    await t.call('PATCH', `/transactions/${atm.id}`, { transferAccountId: cash });
    const [first] = (await t.call('GET', `/transactions?accountId=${bankAccount}`)).body.items.filter(
      (tx: { payee: string }) => tx.payee !== 'ATM',
    );
    await t.call('DELETE', `/transactions/${first.id}`);
    await t.call('PATCH', '/pots/settings', { enabled: true });

    const response = await t.app.request('/api/export', { headers: { authorization: `Bearer ${token}` } });
    expect(response.headers.get('content-disposition')).toBe('attachment; filename="budget-2026-12-14.json"');
    const file = (await response.json()) as {
      format: string;
      version: number;
      tables: Record<string, unknown[]> & { accounts: unknown[] };
    };
    expect(file).toMatchObject({ format: EXPORT_FORMAT, version: EXPORT_VERSION });
    expect(file.tables.accounts).toHaveLength(2);
    expect(file.tables.accounts.every((account) => (account as { bankLinkId: unknown }).bankLinkId === null)).toBe(true);

    const before = {
      accounts: (await t.call('GET', '/accounts')).body.map(({ bank: _bank, ...account }: Record<string, unknown>) => account),
      transactions: (await t.call('GET', '/transactions')).body.items,
      budget: (await t.call('GET', '/budget/2026-12')).body,
      rules: (await t.call('GET', '/rules')).body,
      recurring: (await t.call('GET', '/recurring')).body,
      tags: (await t.call('GET', '/tags')).body,
    };

    // Something already here is replaced.
    await t.call('POST', '/groups', { name: 'Leftover' });
    // Other settings come back as they were.
    const withOther = {
      ...file,
      tables: { ...file.tables, settings: [...(file.tables.settings ?? []), { key: 'other', value: { kept: true } }] },
    };
    const imported = await send(gzipSync(JSON.stringify(withOther)), 'application/gzip');
    expect(imported.status).toBe(200);
    expect(await imported.json()).toMatchObject({ accounts: 2, transactions: before.transactions.length, deletedImports: 1, rules: 1 });

    const accounts = (await t.call('GET', '/accounts')).body;
    expect(accounts.map(({ bank: _bank, ...account }: Record<string, unknown>) => account)).toEqual(before.accounts);
    // The bank isn't linked here yet, but the account remembers syncing.
    expect(accounts.find((account: { id: string }) => account.id === bankAccount)).toMatchObject({
      bank: null,
      lastSyncedAt: '2026-12-14T12:00:00.000Z',
    });
    expect((await t.call('GET', '/transactions')).body.items).toEqual(before.transactions);
    expect((await t.call('GET', '/budget/2026-12')).body).toEqual(before.budget);
    expect((await t.call('GET', '/rules')).body).toEqual(before.rules);
    expect((await t.call('GET', '/recurring')).body).toEqual(before.recurring);
    expect((await t.call('GET', '/tags')).body).toEqual(before.tags);
    expect((await t.call('GET', '/categories')).body.groups.map((g: { name: string }) => g.name)).toEqual(['Bills']);
    // The transfer still has both sides.
    expect((await t.call('GET', `/transactions?accountId=${cash}`)).body.items[0]).toMatchObject({
      amount: 2000,
      transferAccountId: bankAccount,
      categoryId: TRANSFER_CATEGORY_ID,
    });
    // Pots don't move money from two copies at once.
    expect((await t.call('GET', '/pots')).body.settings.enabled).toBe(false);
    expect(await t.repository.getSetting('other')).toEqual({ kept: true });

    // Linking the same bank account again carries on from the export: nothing new, nothing twice,
    // and the transaction deleted before the export stays deleted.
    t.setNow(new Date('2026-12-15T12:00:00Z'));
    expect(await linkBank()).toBe(bankAccount);
    expect((await t.call('GET', '/transactions')).body.items).toHaveLength(before.transactions.length);
  });

  it('accepts a plain JSON file, and says what’s wrong with one it can’t use', async () => {
    await signIn();
    const empty = { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: '2026-12-14T12:00:00.000Z', tables: {} };
    expect((await send(JSON.stringify(empty))).status).toBe(200);
    const error = async (body: string | Buffer, type?: string) => {
      const response = await send(body, type);
      expect(response.status).toBe(400);
      return ((await response.json()) as { error: string }).error;
    };
    expect(await error('not json')).toBe('This file isn’t valid JSON. Choose the file the export made.');
    expect(await error(JSON.stringify({ ...empty, format: 'other' }))).toBe('This isn’t a Budget export file');
    expect(await error(JSON.stringify({ ...empty, version: EXPORT_VERSION + 1 }))).toBe(
      'This file is from a newer version of the app. Update this copy first.',
    );
    expect(await error('plain text', 'application/gzip')).toBe('The file couldn’t be unpacked. Choose the file the export made.');
    // A row that doesn't fit changes nothing.
    await t.call('POST', '/groups', { name: 'Keep me' });
    const broken = { ...empty, tables: { categories: [{ id: 'c1', groupId: 'missing', name: 'Orphan' }] } };
    expect(await error(JSON.stringify(broken))).toMatch(/^The file couldn’t be imported, so nothing was changed: /);
    expect((await t.call('GET', '/categories')).body.groups.map((g: { name: string }) => g.name)).toEqual(['Keep me']);
  });
});

describe('combining a new bank link with an older account', () => {
  it('moves the link to the older account and syncs on from its last sync', async () => {
    await signIn();
    const old = await linkBank();
    const history = (await t.call('GET', '/transactions')).body.items.length;
    await t.call('POST', `/accounts/${old}/unlink`);
    // Some banks give the account a new id when it's linked again, so it arrives as a new account.
    await t.repository['db'].execute(sql`update accounts set external_id = 'old-id' where id = ${old}`);
    t.setNow(new Date('2026-12-15T12:00:00Z'));
    const fresh = await linkBank();
    expect(fresh).not.toBe(old);

    const moved = await t.call('POST', `/accounts/${fresh}/move-link`, { toAccountId: old });
    expect(moved.status).toBe(200);
    expect(moved.body).toMatchObject({ imported: 0, account: { id: old, bank: { institutionName: 'Mock Bank' } } });
    const accounts = (await t.call('GET', '/accounts')).body;
    expect(accounts.map((account: { id: string }) => account.id)).toEqual([old]);
    expect((await t.call('GET', '/transactions')).body.items).toHaveLength(history);
  });

  it('refuses accounts that can’t be combined', async () => {
    await signIn();
    const linked = await linkBank();
    const manual = (await t.call('POST', '/accounts', { name: 'Cash', type: 'cash', onBudget: true, startingBalance: 0 })).body.id;
    const move = (from: string, to: string) => t.call('POST', `/accounts/${from}/move-link`, { toAccountId: to });
    expect((await move(linked, linked)).status).toBe(400);
    expect((await move('missing', manual)).status).toBe(404);
    expect((await move(linked, 'missing')).status).toBe(404);
    expect((await move(manual, linked)).body.error).toBe('Only an account linked to a bank can be combined with another');
    // A manual account never synced, so it has nowhere to carry on from.
    expect((await move(linked, manual)).body.error).toBe('Combine it with an account that synced with a bank before and isn’t linked now');
  });
});
