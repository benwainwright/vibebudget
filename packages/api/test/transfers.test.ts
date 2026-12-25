import { TRANSFER_CATEGORY_ID, TRANSFER_PAYEE_FIXED, conditionsToQuery, type Condition } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Automation } from '../src/automation/index.ts';
import type { ImportedTransaction } from '../src/repository/index.ts';
import { TransfersStore } from '../src/repository/transfers.ts';
import { createTestApp } from './helpers.ts';

/** A query from the conditions rules and schedules had before the query language. */
const q = (conditions: unknown) => conditionsToQuery(conditions as Condition[]);

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;
let current: string;
let cash: string;
let savings: string;

beforeEach(async () => {
  t = await createTestApp();
  const account = async (name: string, type: string, onBudget = true) =>
    (await t.call('POST', '/accounts', { name, type, onBudget, startingBalance: 0 })).body.id as string;
  current = await account('Current', 'current');
  cash = await account('Cash', 'cash');
  savings = await account('Savings', 'savings', false);
});
afterEach(async () => {
  await t.close();
});

const spend = async (accountId: string, amount: number, extra: Record<string, unknown> = {}) =>
  (await t.call('POST', '/transactions', { accountId, date: '2026-12-10', amount, payee: 'ATM', ...extra })).body;
const inAccount = async (accountId: string) => (await t.call('GET', `/transactions?accountId=${accountId}`)).body.items;
const patch = (id: string, changes: Record<string, unknown>) => t.call('PATCH', `/transactions/${id}`, changes);

describe('transfers', () => {
  it('puts the other side of a transfer in the other account, and keeps it in step', async () => {
    const atm = await spend(current, -2000);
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
    expect((await t.call('GET', '/accounts')).body.find((a: { id: string }) => a.id === cash).balance).toBe(2000);
    // Saving it again changes nothing.
    await patch(atm.id, { transferAccountId: cash });
    expect(await inAccount(cash)).toHaveLength(1);

    await patch(atm.id, { amount: -3000, date: '2026-12-11' });
    expect((await inAccount(cash))[0]).toMatchObject({ amount: 3000, date: '2026-12-11' });
    await patch(atm.id, { date: '2026-12-12' });
    expect((await inAccount(cash))[0]).toMatchObject({ amount: 3000, date: '2026-12-12' });
    await patch(atm.id, { memo: 'Cash for the market' });
    expect((await inAccount(cash))[0]).toMatchObject({ amount: 3000 });

    // Moving the transfer to another account moves its other side.
    await patch(atm.id, { transferAccountId: savings });
    expect(await inAccount(cash)).toEqual([]);
    expect((await inAccount(savings))[0]).toMatchObject({ amount: 3000, transferAccountId: current });

    // Giving it a category stops it being a transfer, and the side made for it goes.
    const back = (await patch(atm.id, { categoryId: null })).body;
    expect(back).toMatchObject({ categoryId: null, transferAccountId: null });
    expect(await inAccount(savings)).toEqual([]);

    expect((await patch(atm.id, { transferAccountId: current })).status).toBe(400);
    expect((await patch(atm.id, { transferAccountId: 'missing' })).status).toBe(404);
    expect((await patch('missing', { memo: 'x' })).status).toBe(404);
  });

  it('pairs with a transaction already in the other account', async () => {
    const out = await spend(current, -50000, { payee: 'To savings' });
    await t.repository.imports.importTransactions(savings, [
      { importId: 'early', date: '2026-12-07', amount: 50000, payee: 'From current', memo: '' },
      { importId: 'near', date: '2026-12-12', amount: 50000, payee: 'From current', memo: '' },
      { importId: 'other', date: '2026-12-10', amount: 40000, payee: 'Something else', memo: '' },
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

    // A side that was there already stays when the transfer goes, needing a category again; amounts aren't copied to it.
    await patch(out.id, { amount: -50001 });
    expect((await inAccount(savings)).find((tx: { id: string }) => tx.id === near.id).amount).toBe(50000);
    await patch(out.id, { transferAccountId: null });
    expect((await inAccount(savings)).find((tx: { id: string }) => tx.id === near.id)).toMatchObject({
      categoryId: null,
      transferAccountId: null,
    });
  });

  it('is undone by deleting or splitting either side', async () => {
    const atm = await spend(current, -2000, { transferAccountId: cash });
    expect(atm).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
    const [made] = await inAccount(cash);

    // Deleting the side made in the cash account leaves the bank's side needing a category.
    expect((await t.call('DELETE', `/transactions/${String(made.id)}`)).status).toBe(200);
    expect((await inAccount(current))[0]).toMatchObject({ categoryId: null, transferAccountId: null });

    await patch(atm.id, { transferAccountId: cash });
    expect((await t.call('DELETE', `/transactions/${String(atm.id)}`)).status).toBe(200);
    expect(await inAccount(cash)).toEqual([]);
    expect((await t.call('DELETE', '/transactions/missing')).status).toBe(404);

    const bills = (await t.call('POST', '/groups', { name: 'Bills' })).body;
    const rent = (await t.call('POST', '/categories', { groupId: bills.id, name: 'Rent' })).body;
    const shop = await spend(current, -2000, { transferAccountId: cash });
    const split = await t.call('PUT', `/transactions/${String(shop.id)}/splits`, {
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
    await spend(current, 100000, { payee: 'Pay', categoryId: 'income' });
    await spend(current, -2000, { transferAccountId: cash });
    expect((await t.call('GET', '/budget/2026-12')).body.readyToAssign).toBe(100000);
    await spend(current, -30000, { transferAccountId: savings });
    expect((await t.call('GET', '/budget/2026-12')).body.readyToAssign).toBe(70000);
  });

  it('leaves transfers to a deleted account needing a category', async () => {
    const atm = await spend(current, -2000, { transferAccountId: cash });
    await t.call('DELETE', `/accounts/${cash}`);
    expect((await inAccount(current))[0]).toMatchObject({ id: atm.id, categoryId: null, transferAccountId: null });
  });

  it('hides accounts', async () => {
    expect((await t.call('GET', '/accounts')).body.find((a: { id: string }) => a.id === cash).hidden).toBe(false);
    expect((await t.call('PATCH', `/accounts/${cash}`, { hidden: true })).body.hidden).toBe(true);
  });
});

describe('transfer rules', () => {
  const atmRule = {
    name: 'Cash',
    query: q([{ type: 'text', field: 'payee', operator: 'contains', value: 'atm' }]),
    categoryId: TRANSFER_CATEGORY_ID,
  };

  it('keep an account only for transfers, and check it exists', async () => {
    const rule = (await t.call('POST', '/rules', { ...atmRule, transferAccountId: cash })).body;
    expect(rule.transferAccountId).toBe(cash);
    expect((await t.call('POST', '/rules', { ...atmRule, transferAccountId: 'missing' })).status).toBe(404);
    expect(
      (await t.call('POST', '/rules', { ...atmRule, categoryId: 'income', transferAccountId: cash })).body.transferAccountId,
    ).toBeNull();

    expect((await t.call('PATCH', `/rules/${String(rule.id)}`, { name: 'ATM' })).body.transferAccountId).toBe(cash);
    expect((await t.call('PATCH', `/rules/${String(rule.id)}`, { transferAccountId: savings })).body.transferAccountId).toBe(savings);
    expect((await t.call('PATCH', `/rules/${String(rule.id)}`, { categoryId: 'income' })).body.transferAccountId).toBeNull();
    expect(
      (await t.call('PATCH', `/rules/${String(rule.id)}`, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash })).body
        .transferAccountId,
    ).toBe(cash);
    // A transfer rule can't lose its account: the money would go nowhere.
    expect((await t.call('PATCH', `/rules/${String(rule.id)}`, { transferAccountId: null })).status).toBe(400);
    expect((await t.call('POST', '/rules', atmRule)).status).toBe(400);
    expect((await t.call('PATCH', '/rules/missing', { transferAccountId: cash })).status).toBe(404);
  });

  it('turn saved and imported transactions into transfers', async () => {
    await t.call('POST', '/rules', { ...atmRule, transferAccountId: cash });
    const saved = await spend(current, -1000, { payee: 'ATM Tesco' });
    expect((await t.call('POST', '/rules/apply')).body.categorised).toBe(1);
    expect((await inAccount(current)).find((tx: { id: string }) => tx.id === saved.id)).toMatchObject({ transferAccountId: cash });

    const automation = new Automation(t.repository);
    const incoming: ImportedTransaction[] = [
      { importId: 'b1', date: '2026-12-12', amount: -2000, payee: 'ATM High St', memo: '' },
      { importId: 'b2', date: '2026-12-12', amount: -900, payee: 'Cafe', memo: '' },
      { importId: 'b3', date: '2026-12-12', amount: -500, payee: 'ATM fee', memo: '', categoryId: 'income' },
    ];
    const prepared = await automation.forImport(current, incoming, { payeeMemory: false });
    expect(prepared.map((tx) => tx.transferAccountId)).toEqual([cash, null, null]);
    expect(await t.repository.imports.importTransactions(current, prepared)).toBe(3);
    const cashSides = await inAccount(cash);
    expect(cashSides.map((tx: { amount: number }) => tx.amount).sort()).toEqual([1000, 2000]);
    // Transfers aren't remembered by payee: the rule, which knows the account, decides.
    expect((await t.repository.payees.payeeCategories(['ATM High St'])).has('atm high st')).toBe(false);
  });

  it('let the bank take over a side the app made, when it arrives', async () => {
    const atm = await spend(current, -2000, { transferAccountId: cash, date: '2026-12-11' });
    await spend(current, -2000, { transferAccountId: cash, date: '2026-12-08' });
    await spend(cash, -2000, { payee: 'Lunch' });
    expect(
      await t.repository.imports.importTransactions(cash, [
        { importId: 'c1', date: '2026-12-12', amount: 2000, payee: 'Deposit', memo: '' },
        { importId: 'c2', date: '2026-12-12', amount: 999, payee: 'Other', memo: '' },
      ]),
    ).toBe(1);
    const claimed = (await inAccount(cash)).find((tx: { originalPayee?: string }) => tx.originalPayee === 'Deposit');
    // The nearer of the two waiting sides is taken.
    expect(claimed).toMatchObject({ source: 'bank', date: '2026-12-12', transferAccountId: current });
    expect((await inAccount(current)).find((tx: { id: string }) => tx.id === atm.id).transferAccountId).toBe(cash);
    // Importing it again changes nothing.
    expect(
      await t.repository.imports.importTransactions(cash, [
        { importId: 'c1', date: '2026-12-12', amount: 2000, payee: 'Deposit', memo: '' },
      ]),
    ).toBe(0);
    // Now from the bank, it stays when the transfer goes.
    await patch(atm.id, { categoryId: null });
    expect((await inAccount(cash)).find((tx: { id: string }) => tx.id === claimed.id)).toMatchObject({ categoryId: null });

    // Another account with sides waiting, but none that fit.
    await spend(current, -700, { transferAccountId: savings });
    expect(
      await t.repository.imports.importTransactions(savings, [
        { importId: 's1', date: '2026-12-30', amount: 700, payee: 'Late', memo: '' },
      ]),
    ).toBe(1);
  });
});

describe('a transfer from the bank', () => {
  const move: ImportedTransaction = { importId: 'pot-1', date: '2026-12-12', amount: -20, payee: 'Needs', memo: '' };

  it('is saved with its other side, or not at all', async () => {
    const other = vi.spyOn(TransfersStore.prototype, 'otherSide');
    other.mockRejectedValueOnce(new Error('The connection dropped'));
    const importing = () => t.repository.imports.importTransactions(current, [{ ...move, transferAccountId: savings }]);
    try {
      await expect(importing()).rejects.toThrow('The connection dropped');
      // Half of it would take 20p out of Ready to Assign.
      expect(await inAccount(current)).toEqual([]);

      expect(await importing()).toBe(1);
      expect(await inAccount(current)).toMatchObject([{ amount: -20, transferAccountId: savings }]);
      expect(await inAccount(savings)).toMatchObject([{ amount: 20, transferAccountId: current }]);
      // The bank sends it again.
      expect(await importing()).toBe(0);
      expect(await inAccount(savings)).toHaveLength(1);
    } finally {
      other.mockRestore();
    }
  });
});

describe('the payee of transfers', () => {
  it('is always “Transfer”, and gives way to its own name when it stops being one', async () => {
    const atm = await spend(current, -2000);
    const made = (await patch(atm.id, { transferAccountId: cash })).body;
    expect(made).toMatchObject({ payee: 'Transfer', originalPayee: 'ATM' });

    const refused = await patch(atm.id, { payee: 'Cash machine' });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toBe(TRANSFER_PAYEE_FIXED);
    // Sent back as it is, or was, it isn't a change, and the rest is saved.
    expect((await patch(atm.id, { payee: 'Transfer', memo: 'one' })).body).toMatchObject({ originalPayee: 'ATM', memo: 'one' });
    expect((await patch(atm.id, { payee: 'ATM', memo: 'two' })).body).toMatchObject({ payee: 'Transfer', memo: 'two' });
    const bulk = (await t.call('POST', '/transactions/bulk', { ids: [atm.id], payee: 'Cash machine' })).body;
    expect(bulk).toEqual({ changed: 0, skipped: [{ id: atm.id, reason: TRANSFER_PAYEE_FIXED }] });
    // Nor can it be given one as it becomes a transfer.
    const other = await spend(current, -100);
    expect((await patch(other.id, { payee: 'Cash machine', transferAccountId: cash })).status).toBe(400);

    const back = (await patch(atm.id, { categoryId: null, payee: 'Cash machine' })).body;
    expect(back.payee).toBe('Cash machine');
    expect(back).not.toHaveProperty('originalPayee');
    await patch(atm.id, { transferAccountId: cash });
    expect((await patch(atm.id, { categoryId: null })).body.payee).toBe('Cash machine');
  });

  it('is one payee to list, search and sort by, which can’t be merged', async () => {
    await spend(current, -2000, { transferAccountId: cash });
    await spend(current, -3000, { payee: 'To savings', transferAccountId: savings });
    await spend(current, -500, { payee: 'Zoo' });
    await spend(current, -500, { payee: 'Transfers' });
    const payees = (await t.call('GET', '/payees')).body.map((payee: { name: string; count: number }) => [payee.name, payee.count]);
    expect(payees).toEqual([
      ['Transfer', 4],
      ['Transfers', 1],
      ['Zoo', 1],
    ]);
    expect((await t.call('GET', '/payees/similar')).body).toEqual([]);
    expect((await t.call('POST', '/payees/merge', { payees: ['Transfer', 'Zoo'], name: 'Zoo' })).status).toBe(400);
    expect((await t.call('POST', '/payees/merge', { payees: ['Zoo'], name: 'Transfer' })).status).toBe(400);

    const found = async (query: string) =>
      (await t.call('GET', `/transactions?accountId=${current}&${query}`)).body.items.map(
        (tx: { payee: string; amount: number }) => `${tx.payee} ${String(tx.amount)}`,
      );
    expect((await found('q=payee%20%3D%20Transfer')).sort()).toEqual(['Transfer -2000', 'Transfer -3000']);
    // What it came as still finds it.
    expect(await found('q=atm')).toEqual(['Transfer -2000']);
    expect((await found('sort=payee&order=asc')).map((row: string) => row.split(' ')[0])).toEqual([
      'Transfer',
      'Transfer',
      'Transfers',
      'Zoo',
    ]);
  });

  it('leaves rules going by the name it came with, without renaming it', async () => {
    const atm = await spend(current, -2000, { transferAccountId: cash });
    const query = q([{ type: 'text', field: 'payee', operator: 'is', value: 'ATM' }]);
    await t.call('POST', '/rules', { name: 'Name', query, payee: 'Cash machine' });
    await t.call('POST', '/rules', { name: 'To cash', query, categoryId: 'transfer', transferAccountId: cash });
    expect(await new Automation(t.repository).apply()).toMatchObject({ renamed: 0 });
    const why = (await t.call('GET', `/transactions/${String(atm.id)}/category-explanation`)).body;
    expect(why.rules.map((rule: { name: string }) => rule.name)).toEqual(['Name', 'To cash']);
    expect((await patch(atm.id, { categoryId: null })).body.payee).toBe('ATM');
  });
});
