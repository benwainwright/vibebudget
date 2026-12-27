import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { sql } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { balances, monzoApp } from '#test/support/pots-fixtures.ts';
import { databaseOf } from '#test/support/repository.ts';
import { wrapPots, wrapTransactions } from '#test/support/wrap-monzo.ts';

const database = () => databaseOf(monzoApp.repository);

const potTransfer = (importId: string, amount: number) => ({
  importId,
  date: '2026-12-12',
  amount,
  payee: 'Monzo pot',
  memo: '',
});

const balance = async () => {
  const accounts = await monzoApp.call.body('GET', '/accounts');
  return accounts[0]!.balance;
};

const old = (id: string, amount: number) => ({
  id,
  amount,
  created: '2026-12-01T09:00:00Z',
  settled: '2026-12-01T09:00:00Z',
  currency: 'GBP',
  notes: '',
  description: 'pot_mock_old',
  scheme: 'uk_retail_pot',
  metadata: { pot_id: 'pot_mock_old' },
});

describe('pots as accounts', () => {
  it('moves what was in a pot before its history began out of the account, once, when the pot is new to the app', async () => {
    const accountId = await linkMonzo(monzoApp);
    await database().execute(
      sql`delete from transactions where account_id = ${accountId} and category_id = 'transfer'`,
    );
    await database().execute(sql`delete from accounts where pot_of = ${accountId}`);
    await monzoApp.repository.settings.setSetting('potOpenings', []);
    expect(await balances()).toEqual({ main: 130_790 });

    monzoApp.setNow(new Date('2027-03-25T12:00:00Z'));
    await monzoApp.repository.bankLinks.markSynced({ accountId, at: '2027-03-25T11:00:00Z' });
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await balances()).toEqual({ main: 120_790, Holiday: 10_000, Bills: 0, Later: 0 });
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${accountId}`);
    const opening = items.find((item) => item.categoryId === TRANSFER_CATEGORY_ID);
    expect(opening).toMatchObject({
      payee: 'Transfer',
      originalPayee: 'Starting balance',
      amount: -10_000,
      date: '2026-12-10',
    });
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await balances()).toEqual({ main: 120_790, Holiday: 10_000, Bills: 0, Later: 0 });
    const cash = await monzoApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
    expect(await monzoApp.repository.accounts.firstDate(cash.id, '2027-03-25')).toBe('2027-03-25');
  });

  it('counts a new account’s pots out of its starting balance, and keeps a deleted pot money moved through, closed', async () => {
    wrapPots((pots) =>
      pots.map((pot) => (pot.id === 'pot_mock_holiday' ? { ...pot, balance: 15_000 } : pot)),
    );
    wrapTransactions(async (ask, asked) => [
      ...(await ask(asked)),
      old('tx_old_in', -700),
      old('tx_old_out', 700),
    ]);
    await linkMonzo(monzoApp);
    vi.restoreAllMocks();
    expect(await balances()).toEqual({
      main: 120_790,
      Holiday: 15_000,
      Bills: 0,
      Later: 0,
      'Old pot': 0,
    });
    const accounts = await monzoApp.call.body('GET', '/accounts');
    expect(accounts.find((account) => account.name === 'Old pot')).toMatchObject({
      closed: true,
    });
  });
});

describe('Monzo pot transfers from earlier versions', () => {
  it('are removed on the next sync, and the starting balance corrected to match the bank', async () => {
    const accountId = await linkMonzo(monzoApp);
    await monzoApp.repository.imports.importTransactions(accountId, [potTransfer('old-1', -5000)]);
    await monzoApp.repository.statements.adjustStartingBalance({
      accountId,
      by: -10_000,
      today: '2026-12-14',
    });
    expect(await balance()).toBe(105_790);
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await balance()).toBe(120_790);

    const { items } = await monzoApp.call.body('GET', '/transactions');
    const start = items.find((transaction) => transaction.payee === 'Starting balance');
    await monzoApp.call('DELETE', `/transactions/${start!.id}`);
    await monzoApp.repository.imports.importTransactions(accountId, [potTransfer('old-2', -1)]);
    expect(await balance()).toBe(90_789);
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await balance()).toBe(120_790);

    await monzoApp.repository.imports.importTransactions(accountId, [potTransfer('old-3', 0)]);
    await monzoApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await balance()).toBe(120_790);
  });

  it('adds a starting balance on the given day when the account has nothing else', async () => {
    const manual = await monzoApp.call.body('POST', '/accounts', {
      name: 'Cash',
      type: 'cash',
      balance: 0,
    });
    await monzoApp.repository.statements.adjustStartingBalance({
      accountId: manual.id,
      by: 2500,
      today: '2026-12-14',
    });
    const { items } = await monzoApp.call.body('GET', `/transactions?accountId=${manual.id}`);
    expect(items).toMatchObject([
      {
        payee: 'Starting balance',
        date: '2026-12-14',
        amount: 2500,
        categoryId: INCOME_CATEGORY_ID,
      },
    ]);
  });
});
