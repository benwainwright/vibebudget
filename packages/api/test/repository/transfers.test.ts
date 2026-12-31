import { compareText, TRANSFER_CATEGORY_ID, TRANSFER_PAYEE_FIXED } from '@budget/core';
import { describe, expect, it, vi } from 'bun:test';
import { Automation } from '#src/automation/automation.ts';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import { TransfersStore } from '#src/repository/transfers.ts';
import { errorIn } from '#test/support/call-api.ts';
import { queryOf } from '#test/support/query-of.ts';
import { inAccount, patch, seeded, spend, testApp } from '#test/support/transfers-fixtures.ts';

const atmTransfer = async () => {
  const atm = await spend({ accountId: seeded.current, amount: -2000 });
  const { body: made } = await patch(atm.id, { transferAccountId: seeded.cash });
  expect(made).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash });
  const [other] = await inAccount(seeded.cash);
  return { other, atm };
};

const imported = async (importId: string) => {
  const inAccountResult = await inAccount(seeded.savings);
  return inAccountResult.find(
    (tx) => (tx.originalPayee ?? tx.payee) === 'From current' && tx.date === (importId === 'near' ? '2026-12-12' : '2026-12-07'),
  );
};

describe('transfers', () => {
  it('puts the other side of a transfer in the other account, and keeps it in step', async () => {
    const { other, atm } = await atmTransfer();
    expect(other).toMatchObject({
      amount: 2000,
      date: '2026-12-10',
      payee: 'Transfer',
      originalPayee: 'ATM',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.current,
      source: 'manual',
    });
    const accounts = await testApp.call.body('GET', '/accounts');
    expect(accounts.find((first) => first.id === seeded.cash)!.balance).toBe(2000);
    await patch(atm.id, { transferAccountId: seeded.cash });
    expect(await inAccount(seeded.cash)).toHaveLength(1);
  });

  it('keeps both sides in step', async () => {
    const { atm } = await atmTransfer();
    await patch(atm.id, { amount: -3000, date: '2026-12-11' });
    const [updatedFirst] = await inAccount(seeded.cash);
    expect(updatedFirst).toMatchObject({ amount: 3000, date: '2026-12-11' });
    await patch(atm.id, { date: '2026-12-12' });
    const [laterFirst] = await inAccount(seeded.cash);
    expect(laterFirst).toMatchObject({ amount: 3000, date: '2026-12-12' });
    await patch(atm.id, { memo: 'Cash for the market' });
    const [latestFirst] = await inAccount(seeded.cash);
    expect(latestFirst).toMatchObject({ amount: 3000 });
  });

  it('moves the other side to another account, or takes it away', async () => {
    const { atm } = await atmTransfer();
    await patch(atm.id, { transferAccountId: seeded.savings });
    expect(await inAccount(seeded.cash)).toEqual([]);
    const [finalFirst] = await inAccount(seeded.savings);
    expect(finalFirst).toMatchObject({ amount: 2000, transferAccountId: seeded.current });

    const { body: back } = await patch(atm.id, { categoryId: null });
    expect(back).toMatchObject({ categoryId: null, transferAccountId: null });
    expect(await inAccount(seeded.savings)).toEqual([]);
  });

  it('needs a category, for rules to fill in, once it stops being a transfer', async () => {
    const { atm } = await atmTransfer();
    const { body: stopped } = await patch(atm.id, { transferAccountId: null, payee: 'Cashpoint' });
    expect(stopped).toMatchObject({ categoryId: null, categoryByHand: false, transferAccountId: null, payee: 'Cashpoint' });
    expect(await inAccount(seeded.cash)).toEqual([]);

    const food = await testApp.call.body('POST', '/groups', { name: 'Food' });
    const { id: categoryId } = await testApp.call.body('POST', '/categories', { groupId: food.id, name: 'Food' });
    await patch(atm.id, { categoryId });
    const { body: kept } = await patch(atm.id, { transferAccountId: null });
    expect(kept).toMatchObject({ categoryId, transferAccountId: null });
  });

  it('refuses a transfer that can’t be made', async () => {
    const { atm } = await atmTransfer();
    expect(await patch(atm.id, { transferAccountId: seeded.current })).toHaveProperty('status', 400);
    expect(await patch(atm.id, { transferAccountId: 'missing' })).toHaveProperty('status', 404);
    expect(await patch('missing', { memo: 'x' })).toHaveProperty('status', 404);
  });

  it('pairs with a transaction already in the other account', async () => {
    const out = await spend({ accountId: seeded.current, amount: -50_000, extra: { payee: 'To savings' } });
    await testApp.repository.imports.importTransactions(seeded.savings, [
      { importId: 'early', date: '2026-12-07', amount: 50_000, payee: 'From current', memo: '' },
      { importId: 'near', date: '2026-12-12', amount: 50_000, payee: 'From current', memo: '' },
      { importId: 'other', date: '2026-12-10', amount: 40_000, payee: 'Something else', memo: '' },
    ]);
    await patch(out.id, { transferAccountId: seeded.savings });
    const near = await imported('near');
    expect(near).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.current });
    expect(await imported('early')).toMatchObject({ categoryId: null });
    expect(await inAccount(seeded.savings)).toHaveLength(3);

    await patch(out.id, { amount: -50_001 });
    const updatedInAccountResult = await inAccount(seeded.savings);
    expect(updatedInAccountResult.find((tx) => tx.id === near!.id)!.amount).toBe(50_000);
    await patch(out.id, { transferAccountId: null });
    const laterInAccountResult = await inAccount(seeded.savings);
    expect(laterInAccountResult.find((tx) => tx.id === near!.id)).toMatchObject({
      categoryId: null,
      transferAccountId: null,
    });
  });

  it('is undone by deleting or splitting either side', async () => {
    const atm = await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash } });
    expect(atm).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash });
    const [made] = await inAccount(seeded.cash);

    expect(await testApp.call.status('DELETE', `/transactions/${made!.id}`)).toBe(200);
    const [first] = await inAccount(seeded.current);
    expect(first).toMatchObject({ categoryId: null, transferAccountId: null });

    await patch(atm.id, { transferAccountId: seeded.cash });
    expect(await testApp.call.status('DELETE', `/transactions/${atm.id}`)).toBe(200);
    expect(await inAccount(seeded.cash)).toEqual([]);
    expect(await testApp.call.status('DELETE', '/transactions/missing')).toBe(404);

    const bills = await testApp.call.body('POST', '/groups', { name: 'Bills' });
    const rent = await testApp.call.body('POST', '/categories', { groupId: bills.id, name: 'Rent' });
    const shop = await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash } });
    const split = await testApp.call('PUT', `/transactions/${shop.id}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1500, payee: 'Landlord' },
        { categoryId: rent.id, amount: -500 },
      ],
    });
    expect(split.body.splits).toEqual([
      { categoryId: rent.id, amount: -1500, payee: 'Landlord', transferAccountId: null },
      { categoryId: rent.id, amount: -500, payee: '', transferAccountId: null },
    ]);
    expect(await inAccount(seeded.cash)).toEqual([]);
  });

  it('counts money moved out of the budget, or set aside as cash', async () => {
    await spend({ accountId: seeded.current, amount: 100_000, extra: { payee: 'Pay', categoryId: 'income' } });
    await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash } });
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('readyToAssign', 98_000);
    await spend({ accountId: seeded.current, amount: -30_000, extra: { transferAccountId: seeded.savings } });
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('readyToAssign', 68_000);
  });

  it('leaves transfers to a deleted account needing a category', async () => {
    const atm = await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash } });
    await testApp.call('DELETE', `/accounts/${seeded.cash}`);
    const [first] = await inAccount(seeded.current);
    expect(first).toMatchObject({ id: atm.id, categoryId: null, transferAccountId: null });
  });

  it('hides accounts', async () => {
    const accounts = await testApp.call.body('GET', '/accounts');
    expect(accounts.find((first) => first.id === seeded.cash)!.hidden).toBe(false);
    expect(await testApp.call.body('PATCH', `/accounts/${seeded.cash}`, { hidden: true })).toHaveProperty('hidden', true);
  });
});

describe('a transfer from the bank', () => {
  const move: ImportedTransaction = { importId: 'pot-1', date: '2026-12-12', amount: -20, payee: 'Needs', memo: '' };

  const importing = () => testApp.repository.imports.importTransactions(seeded.current, [{ ...move, transferAccountId: seeded.savings }]);

  it('is saved with its other side, or not at all', async () => {
    const other = vi.spyOn(TransfersStore.prototype, 'addOtherSide');
    other.mockRejectedValueOnce(new Error('The connection dropped'));
    try {
      await expect(importing()).rejects.toThrow('The connection dropped');
      expect(await inAccount(seeded.current)).toEqual([]);

      expect(await importing()).toBe(1);
      expect(await inAccount(seeded.current)).toMatchObject([{ amount: -20, transferAccountId: seeded.savings }]);
      expect(await inAccount(seeded.savings)).toMatchObject([{ amount: 20, transferAccountId: seeded.current }]);
      expect(await importing()).toBe(0);
      expect(await inAccount(seeded.savings)).toHaveLength(1);
    } finally {
      other.mockRestore();
    }
  });
});

const found = async (query: string) => {
  const { items } = await testApp.call.body('GET', `/transactions?accountId=${seeded.current}&${query}`);
  return items.map((tx) => `${tx.payee} ${String(tx.amount)}`);
};

describe('the payee of transfers', () => {
  it('is always “Transfer”, and gives way to its own name when it stops being one', async () => {
    const atm = await spend({ accountId: seeded.current, amount: -2000 });
    const { body: made } = await patch(atm.id, { transferAccountId: seeded.cash });
    expect(made).toMatchObject({ payee: 'Transfer', originalPayee: 'ATM' });

    const refused = await patch(atm.id, { payee: 'Cash machine' });
    expect(refused.status).toBe(400);
    expect(errorIn(refused)).toBe(TRANSFER_PAYEE_FIXED);
    const { body } = await patch(atm.id, { payee: 'Transfer', memo: 'one' });
    expect(body).toMatchObject({ originalPayee: 'ATM', memo: 'one' });
    const { body: updatedBody } = await patch(atm.id, { payee: 'ATM', memo: 'two' });
    expect(updatedBody).toMatchObject({ payee: 'Transfer', memo: 'two' });
    const bulk = await testApp.call.body('POST', '/transactions/bulk', { ids: [atm.id], payee: 'Cash machine' });
    expect(bulk).toEqual({ changed: 0, skipped: [{ id: atm.id, reason: TRANSFER_PAYEE_FIXED }] });
    const other = await spend({ accountId: seeded.current, amount: -100 });
    expect(await patch(other.id, { payee: 'Cash machine', transferAccountId: seeded.cash })).toHaveProperty('status', 400);

    const { body: back } = await patch(atm.id, { categoryId: null, payee: 'Cash machine' });
    expect(back.payee).toBe('Cash machine');
    expect(back).not.toHaveProperty('originalPayee');
    await patch(atm.id, { transferAccountId: seeded.cash });
    expect(await patch(atm.id, { categoryId: null })).toHaveProperty('body.payee', 'Cash machine');
  });

  it('is one payee to search and sort by, which isn’t listed and can’t be merged', async () => {
    await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash } });
    await spend({ accountId: seeded.current, amount: -3000, extra: { payee: 'To savings', transferAccountId: seeded.savings } });
    await spend({ accountId: seeded.current, amount: -500, extra: { payee: 'Zoo' } });
    await spend({ accountId: seeded.current, amount: -500, extra: { payee: 'Transfers' } });
    const updatedPayees = await testApp.call.body('GET', '/payees');
    const payees = updatedPayees.map((payee) => [payee.name, payee.count]);
    expect(payees).toEqual([
      ['Transfers', 1],
      ['Zoo', 1],
    ]);
    expect(await testApp.call.body('GET', '/payees/similar')).toEqual([]);
    expect(await testApp.call.status('POST', '/payees/merge', { payees: ['Transfer', 'Zoo'], name: 'Zoo' })).toBe(400);
    expect(await testApp.call.status('POST', '/payees/merge', { payees: ['Zoo'], name: 'Transfer' })).toBe(400);
    const foundResult = await found('q=payee%20%3D%20Transfer');
    expect(foundResult.toSorted(compareText)).toEqual(['Transfer -2000', 'Transfer -3000']);
    expect(await found('q=atm')).toEqual(['Transfer -2000']);
    const withoutTransfers = await found('q=transfer%20%3D%20no');
    expect(withoutTransfers.toSorted(compareText)).toEqual(['Transfers -500', 'Zoo -500']);
    const updatedFoundResult = await found('sort=payee&order=asc');
    expect(updatedFoundResult.map((row) => row.split(' ', 1)[0])).toEqual(['Transfer', 'Transfer', 'Transfers', 'Zoo']);
  });

  it('leaves rules going by the name it came with, without renaming it', async () => {
    const atm = await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash } });
    const query = queryOf([{ type: 'text', field: 'payee', operator: 'is', value: 'ATM' }]);
    await testApp.call('POST', '/rules', { name: 'Name', query, payee: 'Cash machine' });
    await testApp.call('POST', '/rules', { name: 'To cash', query, categoryId: 'transfer', transferAccountId: seeded.cash });
    expect(await new Automation(testApp.repository).apply()).toMatchObject({ renamed: 0 });
    const why = await testApp.call.body('GET', `/transactions/${atm.id}/category-explanation`);
    expect(why.rules.map((rule) => rule.name)).toEqual(['Name', 'To cash']);
    expect(await patch(atm.id, { categoryId: null })).toHaveProperty('body.payee', 'ATM');
  });
});
