import { TRANSFER_CATEGORY_ID, TRANSFER_PAYEE_FIXED, conditionsToQuery, type Condition, inTextOrder } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Automation } from '../src/automation/index.ts';
import type { ImportedTransaction } from '../src/repository/index.ts';
import { TransfersStore } from '../src/repository/transfers.ts';
import { createTestApp } from './helpers.ts';

const queryOf = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let testApp: TestApp;
let current: string;
let cash: string;
let savings: string;

beforeEach(async () => {
  testApp = await createTestApp();
  const account = async ({ name, type, onBudget = true }: { name: string; type: string; onBudget?: boolean }) =>
    (await testApp.call('POST', '/accounts', { name, type, onBudget, startingBalance: 0 })).body.id as string;
  current = await account({ name: 'Current', type: 'current' });
  cash = await account({ name: 'Cash', type: 'cash' });
  savings = await account({ name: 'Savings', type: 'savings', onBudget: false });
});
afterEach(async () => {
  await testApp.close();
});

const spend = async ({ accountId, amount, extra = {} }: { accountId: string; amount: number; extra?: Record<string, unknown> }) =>
  (await testApp.call('POST', '/transactions', { accountId, date: '2026-12-10', amount, payee: 'ATM', ...extra })).body;
const inAccount = async (accountId: string) => (await testApp.call('GET', `/transactions?accountId=${accountId}`)).body.items;
const patch = (id: string, changes: Record<string, unknown>) => testApp.call('PATCH', `/transactions/${id}`, changes);

describe('transfers', () => {
  it('puts the other side of a transfer in the other account, and keeps it in step', async () => {
    const atm = await spend({ accountId: current, amount: -2000 });
    const made = (await patch(atm.id, { transferAccountId: cash })).body;
    expect(made).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
    const [other] = await inAccount(cash);
    expect(other).toMatchObject({
      amount: 2000,
      date: '2026-12-10',
      payee: 'Transfer',
      originalPayee: 'ATM',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: current,
      source: 'manual',
    });
    expect((await testApp.call('GET', '/accounts')).body.find((first: { id: string }) => first.id === cash).balance).toBe(2000);
    await patch(atm.id, { transferAccountId: cash });
    expect(await inAccount(cash)).toHaveLength(1);

    await patch(atm.id, { amount: -3000, date: '2026-12-11' });
    expect((await inAccount(cash))[0]).toMatchObject({ amount: 3000, date: '2026-12-11' });
    await patch(atm.id, { date: '2026-12-12' });
    expect((await inAccount(cash))[0]).toMatchObject({ amount: 3000, date: '2026-12-12' });
    await patch(atm.id, { memo: 'Cash for the market' });
    expect((await inAccount(cash))[0]).toMatchObject({ amount: 3000 });

    await patch(atm.id, { transferAccountId: savings });
    expect(await inAccount(cash)).toEqual([]);
    expect((await inAccount(savings))[0]).toMatchObject({ amount: 3000, transferAccountId: current });

    const back = (await patch(atm.id, { categoryId: null })).body;
    expect(back).toMatchObject({ categoryId: null, transferAccountId: null });
    expect(await inAccount(savings)).toEqual([]);

    expect((await patch(atm.id, { transferAccountId: current })).status).toBe(400);
    expect((await patch(atm.id, { transferAccountId: 'missing' })).status).toBe(404);
    expect((await patch('missing', { memo: 'x' })).status).toBe(404);
  });

  it('pairs with a transaction already in the other account', async () => {
    const out = await spend({ accountId: current, amount: -50_000, extra: { payee: 'To savings' } });
    await testApp.repository.imports.importTransactions(savings, [
      { importId: 'early', date: '2026-12-07', amount: 50_000, payee: 'From current', memo: '' },
      { importId: 'near', date: '2026-12-12', amount: 50_000, payee: 'From current', memo: '' },
      { importId: 'other', date: '2026-12-10', amount: 40_000, payee: 'Something else', memo: '' },
    ]);
    const imported = async (importId: string) =>
      (await inAccount(savings)).find(
        (tx: { payee: string; originalPayee?: string; date: string }) =>
          (tx.originalPayee ?? tx.payee) === 'From current' && tx.date === (importId === 'near' ? '2026-12-12' : '2026-12-07'),
      );
    await patch(out.id, { transferAccountId: savings });
    const near = await imported('near');
    expect(near).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: current });
    expect(await imported('early')).toMatchObject({ categoryId: null });
    expect(await inAccount(savings)).toHaveLength(3);

    await patch(out.id, { amount: -50_001 });
    expect((await inAccount(savings)).find((tx: { id: string }) => tx.id === near.id).amount).toBe(50_000);
    await patch(out.id, { transferAccountId: null });
    expect((await inAccount(savings)).find((tx: { id: string }) => tx.id === near.id)).toMatchObject({
      categoryId: null,
      transferAccountId: null,
    });
  });

  it('is undone by deleting or splitting either side', async () => {
    const atm = await spend({ accountId: current, amount: -2000, extra: { transferAccountId: cash } });
    expect(atm).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
    const [made] = await inAccount(cash);

    expect((await testApp.call('DELETE', `/transactions/${String(made.id)}`)).status).toBe(200);
    expect((await inAccount(current))[0]).toMatchObject({ categoryId: null, transferAccountId: null });

    await patch(atm.id, { transferAccountId: cash });
    expect((await testApp.call('DELETE', `/transactions/${String(atm.id)}`)).status).toBe(200);
    expect(await inAccount(cash)).toEqual([]);
    expect((await testApp.call('DELETE', '/transactions/missing')).status).toBe(404);

    const bills = (await testApp.call('POST', '/groups', { name: 'Bills' })).body;
    const rent = (await testApp.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
    const shop = await spend({ accountId: current, amount: -2000, extra: { transferAccountId: cash } });
    const split = await testApp.call('PUT', `/transactions/${String(shop.id)}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1500, payee: 'Landlord' },
        { categoryId: rent.id, amount: -500 },
      ],
    });
    expect(split.body.splits).toEqual([
      { categoryId: rent.id, amount: -1500, payee: 'Landlord', transferAccountId: null },
      { categoryId: rent.id, amount: -500, payee: '', transferAccountId: null },
    ]);
    expect(await inAccount(cash)).toEqual([]);
  });

  it('counts money moved out of the budget, but not between budget accounts', async () => {
    await spend({ accountId: current, amount: 100_000, extra: { payee: 'Pay', categoryId: 'income' } });
    await spend({ accountId: current, amount: -2000, extra: { transferAccountId: cash } });
    expect((await testApp.call('GET', '/budget/2026-12')).body.readyToAssign).toBe(100_000);
    await spend({ accountId: current, amount: -30_000, extra: { transferAccountId: savings } });
    expect((await testApp.call('GET', '/budget/2026-12')).body.readyToAssign).toBe(70_000);
  });

  it('leaves transfers to a deleted account needing a category', async () => {
    const atm = await spend({ accountId: current, amount: -2000, extra: { transferAccountId: cash } });
    await testApp.call('DELETE', `/accounts/${cash}`);
    expect((await inAccount(current))[0]).toMatchObject({ id: atm.id, categoryId: null, transferAccountId: null });
  });

  it('hides accounts', async () => {
    expect((await testApp.call('GET', '/accounts')).body.find((first: { id: string }) => first.id === cash).hidden).toBe(false);
    expect((await testApp.call('PATCH', `/accounts/${cash}`, { hidden: true })).body.hidden).toBe(true);
  });
});

describe('transfer rules', () => {
  const atmRule = {
    name: 'Cash',
    query: queryOf([{ type: 'text', field: 'payee', operator: 'contains', value: 'atm' }]),
    categoryId: TRANSFER_CATEGORY_ID,
  };

  it('keep an account only for transfers, and check it exists', async () => {
    const rule = (await testApp.call('POST', '/rules', { ...atmRule, transferAccountId: cash })).body;
    expect(rule.transferAccountId).toBe(cash);
    expect((await testApp.call('POST', '/rules', { ...atmRule, transferAccountId: 'missing' })).status).toBe(404);
    expect(
      (await testApp.call('POST', '/rules', { ...atmRule, categoryId: 'income', transferAccountId: cash })).body.transferAccountId,
    ).toBeNull();

    expect((await testApp.call('PATCH', `/rules/${String(rule.id)}`, { name: 'ATM' })).body.transferAccountId).toBe(cash);
    expect((await testApp.call('PATCH', `/rules/${String(rule.id)}`, { transferAccountId: savings })).body.transferAccountId).toBe(savings);
    expect((await testApp.call('PATCH', `/rules/${String(rule.id)}`, { categoryId: 'income' })).body.transferAccountId).toBeNull();
    expect(
      (await testApp.call('PATCH', `/rules/${String(rule.id)}`, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash })).body
        .transferAccountId,
    ).toBe(cash);
    expect((await testApp.call('PATCH', `/rules/${String(rule.id)}`, { transferAccountId: null })).status).toBe(400);
    expect((await testApp.call('POST', '/rules', atmRule)).status).toBe(400);
    expect((await testApp.call('PATCH', '/rules/missing', { transferAccountId: cash })).status).toBe(404);
  });

  it('turn saved and imported transactions into transfers', async () => {
    await testApp.call('POST', '/rules', { ...atmRule, transferAccountId: cash });
    const saved = await spend({ accountId: current, amount: -1000, extra: { payee: 'ATM Tesco' } });
    expect((await testApp.call('POST', '/rules/apply')).body.categorised).toBe(1);
    expect((await inAccount(current)).find((tx: { id: string }) => tx.id === saved.id)).toMatchObject({ transferAccountId: cash });

    const automation = new Automation(testApp.repository);
    const incoming: ImportedTransaction[] = [
      { importId: 'b1', date: '2026-12-12', amount: -2000, payee: 'ATM High St', memo: '' },
      { importId: 'b2', date: '2026-12-12', amount: -900, payee: 'Cafe', memo: '' },
      { importId: 'b3', date: '2026-12-12', amount: -500, payee: 'ATM fee', memo: '', categoryId: 'income' },
    ];
    const prepared = await automation.forImport(current, incoming, { payeeMemory: false });
    expect(prepared.map((tx) => tx.transferAccountId)).toEqual([cash, null, null]);
    expect(await testApp.repository.imports.importTransactions(current, prepared)).toBe(3);
    const cashSides = await inAccount(cash);
    expect(cashSides.map((tx: { amount: number }) => tx.amount).toSorted((first: number, second: number) => first - second)).toEqual([
      1000, 2000,
    ]);
    expect((await testApp.repository.payees.payeeCategories(['ATM High St'])).has('atm high st')).toBe(false);
  });

  it('let the bank take over a side the app made, when it arrives', async () => {
    const atm = await spend({ accountId: current, amount: -2000, extra: { transferAccountId: cash, date: '2026-12-11' } });
    await spend({ accountId: current, amount: -2000, extra: { transferAccountId: cash, date: '2026-12-08' } });
    await spend({ accountId: cash, amount: -2000, extra: { payee: 'Lunch' } });
    expect(
      await testApp.repository.imports.importTransactions(cash, [
        { importId: 'c1', date: '2026-12-12', amount: 2000, payee: 'Deposit', memo: '' },
        { importId: 'c2', date: '2026-12-12', amount: 999, payee: 'Other', memo: '' },
      ]),
    ).toBe(1);
    const claimed = (await inAccount(cash)).find((tx: { originalPayee?: string }) => tx.originalPayee === 'Deposit');
    expect(claimed).toMatchObject({ source: 'bank', date: '2026-12-12', transferAccountId: current });
    expect((await inAccount(current)).find((tx: { id: string }) => tx.id === atm.id).transferAccountId).toBe(cash);
    expect(
      await testApp.repository.imports.importTransactions(cash, [
        { importId: 'c1', date: '2026-12-12', amount: 2000, payee: 'Deposit', memo: '' },
      ]),
    ).toBe(0);
    await patch(atm.id, { categoryId: null });
    expect((await inAccount(cash)).find((tx: { id: string }) => tx.id === claimed.id)).toMatchObject({ categoryId: null });

    await spend({ accountId: current, amount: -700, extra: { transferAccountId: savings } });
    expect(
      await testApp.repository.imports.importTransactions(savings, [
        { importId: 's1', date: '2026-12-30', amount: 700, payee: 'Late', memo: '' },
      ]),
    ).toBe(1);
  });
});

describe('a transfer from the bank', () => {
  const move: ImportedTransaction = { importId: 'pot-1', date: '2026-12-12', amount: -20, payee: 'Needs', memo: '' };

  const importing = () => testApp.repository.imports.importTransactions(current, [{ ...move, transferAccountId: savings }]);

  it('is saved with its other side, or not at all', async () => {
    const other = vi.spyOn(TransfersStore.prototype, 'otherSide');
    other.mockRejectedValueOnce(new Error('The connection dropped'));
    try {
      await expect(importing()).rejects.toThrow('The connection dropped');
      expect(await inAccount(current)).toEqual([]);

      expect(await importing()).toBe(1);
      expect(await inAccount(current)).toMatchObject([{ amount: -20, transferAccountId: savings }]);
      expect(await inAccount(savings)).toMatchObject([{ amount: 20, transferAccountId: current }]);
      expect(await importing()).toBe(0);
      expect(await inAccount(savings)).toHaveLength(1);
    } finally {
      other.mockRestore();
    }
  });
});

describe('the payee of transfers', () => {
  it('is always “Transfer”, and gives way to its own name when it stops being one', async () => {
    const atm = await spend({ accountId: current, amount: -2000 });
    const made = (await patch(atm.id, { transferAccountId: cash })).body;
    expect(made).toMatchObject({ payee: 'Transfer', originalPayee: 'ATM' });

    const refused = await patch(atm.id, { payee: 'Cash machine' });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toBe(TRANSFER_PAYEE_FIXED);
    expect((await patch(atm.id, { payee: 'Transfer', memo: 'one' })).body).toMatchObject({ originalPayee: 'ATM', memo: 'one' });
    expect((await patch(atm.id, { payee: 'ATM', memo: 'two' })).body).toMatchObject({ payee: 'Transfer', memo: 'two' });
    const bulk = (await testApp.call('POST', '/transactions/bulk', { ids: [atm.id], payee: 'Cash machine' })).body;
    expect(bulk).toEqual({ changed: 0, skipped: [{ id: atm.id, reason: TRANSFER_PAYEE_FIXED }] });
    const other = await spend({ accountId: current, amount: -100 });
    expect((await patch(other.id, { payee: 'Cash machine', transferAccountId: cash })).status).toBe(400);

    const back = (await patch(atm.id, { categoryId: null, payee: 'Cash machine' })).body;
    expect(back.payee).toBe('Cash machine');
    expect(back).not.toHaveProperty('originalPayee');
    await patch(atm.id, { transferAccountId: cash });
    expect((await patch(atm.id, { categoryId: null })).body.payee).toBe('Cash machine');
  });

  it('is one payee to list, search and sort by, which can’t be merged', async () => {
    await spend({ accountId: current, amount: -2000, extra: { transferAccountId: cash } });
    await spend({ accountId: current, amount: -3000, extra: { payee: 'To savings', transferAccountId: savings } });
    await spend({ accountId: current, amount: -500, extra: { payee: 'Zoo' } });
    await spend({ accountId: current, amount: -500, extra: { payee: 'Transfers' } });
    const payees = (await testApp.call('GET', '/payees')).body.map((payee: { name: string; count: number }) => [payee.name, payee.count]);
    expect(payees).toEqual([
      ['Transfer', 4],
      ['Transfers', 1],
      ['Zoo', 1],
    ]);
    expect((await testApp.call('GET', '/payees/similar')).body).toEqual([]);
    expect((await testApp.call('POST', '/payees/merge', { payees: ['Transfer', 'Zoo'], name: 'Zoo' })).status).toBe(400);
    expect((await testApp.call('POST', '/payees/merge', { payees: ['Zoo'], name: 'Transfer' })).status).toBe(400);

    const found = async (query: string) =>
      (await testApp.call('GET', `/transactions?accountId=${current}&${query}`)).body.items.map(
        (tx: { payee: string; amount: number }) => `${tx.payee} ${String(tx.amount)}`,
      );
    expect((await found('q=payee%20%3D%20Transfer')).toSorted(inTextOrder)).toEqual(['Transfer -2000', 'Transfer -3000']);
    expect(await found('q=atm')).toEqual(['Transfer -2000']);
    expect((await found('sort=payee&order=asc')).map((row: string) => row.split(' ', 1)[0])).toEqual([
      'Transfer',
      'Transfer',
      'Transfers',
      'Zoo',
    ]);
  });

  it('leaves rules going by the name it came with, without renaming it', async () => {
    const atm = await spend({ accountId: current, amount: -2000, extra: { transferAccountId: cash } });
    const query = queryOf([{ type: 'text', field: 'payee', operator: 'is', value: 'ATM' }]);
    await testApp.call('POST', '/rules', { name: 'Name', query, payee: 'Cash machine' });
    await testApp.call('POST', '/rules', { name: 'To cash', query, categoryId: 'transfer', transferAccountId: cash });
    expect(await new Automation(testApp.repository).apply()).toMatchObject({ renamed: 0 });
    const why = (await testApp.call('GET', `/transactions/${String(atm.id)}/category-explanation`)).body;
    expect(why.rules.map((rule: { name: string }) => rule.name)).toEqual(['Name', 'To cash']);
    expect((await patch(atm.id, { categoryId: null })).body.payee).toBe('ATM');
  });
});
