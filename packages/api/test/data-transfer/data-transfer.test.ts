import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { EXPORT_FORMAT, EXPORT_VERSION } from '#src/data-transfer/tables.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { perTest } from '#test/support/per-test.ts';
import { createTestApp } from '#test/support/test-app.ts';

const testApp = perTest(() => createTestApp());

const send = (body: string | Buffer, type = 'application/json') =>
  testApp.app.request('/api/import', {
    method: 'POST',
    headers: { authorization: `Bearer ${testApp.call.token}`, 'content-type': type },
    body,
  });

const fullBudget = async () => {
  const bankAccount = await linkMonzo(testApp);
  const { id: cash } = await testApp.call.body('POST', '/accounts', {
    name: 'Cash',
    type: 'cash',
    onBudget: true,
    startingBalance: 0,
  });
  const group = await testApp.call.body('POST', '/groups', { name: 'Bills' });
  const rent = await testApp.call.body('POST', '/categories', { groupId: group.id, name: 'Rent' });
  await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 50_000 });
  await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}/target`, { amount: 60_000 });
  const query = 'payee ~ landlord';
  await testApp.call('POST', '/rules', { name: 'Rent', query, categoryId: rent.id });
  await testApp.call('POST', '/recurring', {
    name: 'Rent',
    frequency: 'monthly',
    categoryId: rent.id,
    query,
    amount: -50_000,
    anchorDate: '2026-12-01',
  });
  const atm = await testApp.call.body('POST', '/transactions', {
    accountId: bankAccount,
    date: '2026-12-10',
    amount: -2000,
    payee: 'ATM',
    note: 'Float',
    tags: ['cash'],
  });
  await testApp.call('PATCH', `/transactions/${atm.id}`, { transferAccountId: cash });
  const { items } = await testApp.call.body('GET', `/transactions?accountId=${bankAccount}`);
  const first = items.find((tx) => tx.payee !== 'ATM');
  await testApp.call('DELETE', `/transactions/${first!.id}`);
  await testApp.call('PATCH', '/pots/settings', { enabled: true });
  return { bankAccount, cash };
};

const exportedFile = async () => {
  const response = await testApp.app.request('/api/export', {
    headers: { authorization: `Bearer ${testApp.call.token}` },
  });
  expect(response.headers.get('content-disposition')).toBe(
    'attachment; filename="budget-2026-12-14.json"',
  );
  const file = (await response.json()) as {
    format: string;
    version: number;
    tables: Record<string, unknown[]> & { accounts: unknown[] };
  };
  expect(file).toMatchObject({ format: EXPORT_FORMAT, version: EXPORT_VERSION });
  expect(file.tables.accounts).toHaveLength(5);
  expect(
    file.tables.accounts.every(
      (account) => (account as { bankLinkId: unknown }).bankLinkId === null,
    ),
  ).toBe(true);
  return file;
};

const budgetNow = async () => {
  const updatedAccounts = await testApp.call.body('GET', '/accounts');
  const { items } = await testApp.call.body('GET', '/transactions');
  return {
    accounts: updatedAccounts.map(({ bank: _bank, ...account }) => account),
    transactions: items,
    budget: await testApp.call.body('GET', '/budget/2026-12'),
    rules: await testApp.call.body('GET', '/rules'),
    recurring: await testApp.call.body('GET', '/recurring'),
    tags: await testApp.call.body('GET', '/tags'),
  };
};

const budgetIsBack = async ({
  before,
  bankAccount,
}: {
  before: Awaited<ReturnType<typeof budgetNow>>;
  bankAccount: string;
}) => {
  const accounts = await testApp.call.body('GET', '/accounts');
  expect(accounts.map(({ bank: _bank, ...account }) => account)).toEqual(before.accounts);
  expect(accounts.find((account) => account.id === bankAccount)).toMatchObject({
    bank: null,
    lastSyncedAt: '2026-12-14T12:00:00.000Z',
  });
  expect(await testApp.call.body('GET', '/transactions')).toHaveProperty(
    'items',
    before.transactions,
  );
  expect(await testApp.call.body('GET', '/budget/2026-12')).toEqual(before.budget);
  expect(await testApp.call.body('GET', '/rules')).toEqual(before.rules);
  expect(await testApp.call.body('GET', '/recurring')).toEqual(before.recurring);
  expect(await testApp.call.body('GET', '/tags')).toEqual(before.tags);
  const { groups } = await testApp.call.body('GET', '/categories');
  expect(groups.map((group) => group.name)).toEqual(['Bills']);
};

describe('exporting and importing', () => {
  it('puts back everything from an export, and relinking the bank brings in nothing twice', async () => {
    const { bankAccount, cash } = await fullBudget();
    const file = await exportedFile();
    const before = await budgetNow();
    await testApp.call('POST', '/groups', { name: 'Leftover' });
    const withOther = {
      ...file,
      tables: {
        ...file.tables,
        settings: [...(file.tables['settings'] ?? []), { key: 'other', value: { kept: true } }],
      },
    };
    const imported = await send(gzipSync(JSON.stringify(withOther)), 'application/gzip');
    expect(imported.status).toBe(200);
    expect(await imported.json()).toMatchObject({
      accounts: 5,
      transactions: before.transactions.length,
      deletedImports: 1,
      rules: 1,
    });
    await budgetIsBack({ before, bankAccount });
    const { items: updatedItems } = await testApp.call.body(
      'GET',
      `/transactions?accountId=${cash}`,
    );
    expect(updatedItems[0]).toMatchObject({
      amount: 2000,
      transferAccountId: bankAccount,
      categoryId: TRANSFER_CATEGORY_ID,
    });
    expect(await testApp.call.body('GET', '/pots')).toHaveProperty('settings.enabled', false);
    expect(await testApp.repository.settings.getSetting('other')).toEqual({ kept: true });

    testApp.setNow(new Date('2026-12-15T12:00:00Z'));
    expect(await linkMonzo(testApp)).toBe(bankAccount);
    expect(await testApp.call.body('GET', '/transactions')).toHaveProperty(
      'items.length',
      before.transactions.length,
    );
  });

  it('leaves nothing from before the import, such as what auto budget did', async () => {
    const file = await testApp.call.body('GET', '/export');
    await testApp.call('POST', '/budget/auto');
    expect(await testApp.call.body('GET', '/budget/auto/runs')).toHaveProperty('runs.length', 1);
    expect(await send(JSON.stringify(file))).toHaveProperty('status', 200);
    expect(await testApp.call.body('GET', '/budget/auto/runs')).toHaveProperty('runs', []);
  });

  it('accepts a plain JSON file, and says what’s wrong with one it can’t use', async () => {
    const empty = {
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: '2026-12-14T12:00:00.000Z',
      tables: {},
    };
    expect(await send(JSON.stringify(empty))).toHaveProperty('status', 200);
    const error = async (body: string | Buffer, type?: string) => {
      const response = await send(body, type);
      expect(response.status).toBe(400);
      return ((await response.json()) as { error: string }).error;
    };
    expect(await error('not json')).toBe(
      'This file isn’t valid JSON. Choose the file the export made.',
    );
    expect(await error(JSON.stringify({ ...empty, format: 'other' }))).toBe(
      'This isn’t a Budget export file',
    );
    expect(await error(JSON.stringify({ ...empty, version: EXPORT_VERSION + 1 }))).toBe(
      'This file is from a newer version of the app. Update this copy first.',
    );
    expect(await error('plain text', 'application/gzip')).toBe(
      'The file couldn’t be unpacked. Choose the file the export made.',
    );
    await testApp.call('POST', '/groups', { name: 'Keep me' });
    const broken = {
      ...empty,
      tables: { categories: [{ id: 'c1', groupId: 'missing', name: 'Orphan' }] },
    };
    expect(await error(JSON.stringify(broken))).toMatch(
      /^The file couldn’t be imported, so nothing was changed: /,
    );
    const { groups } = await testApp.call.body('GET', '/categories');
    expect(groups.map((group) => group.name)).toEqual(['Keep me']);
  });
});
