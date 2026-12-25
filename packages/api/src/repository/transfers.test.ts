import { describe, it, expect } from 'vitest';
import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { testApp, seeded, spend, inAccount, patch } from '../test/transfers-fixtures.ts';

const atmTransfer = async () => {
  const atm = await spend({ accountId: seeded.current, amount: -2000 });
  const { body: made } = await patch(atm.id, { transferAccountId: seeded.cash });
  expect(made).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash });
  const [other] = await inAccount(seeded.cash);
  return { other, atm };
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
    const imported = async (importId: string) => {
      const inAccountResult = await inAccount(seeded.savings);
      return inAccountResult.find(
        (tx) => (tx.originalPayee ?? tx.payee) === 'From current' && tx.date === (importId === 'near' ? '2026-12-12' : '2026-12-07'),
      );
    };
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

  it('counts money moved out of the budget, but not between budget accounts', async () => {
    await spend({ accountId: seeded.current, amount: 100_000, extra: { payee: 'Pay', categoryId: 'income' } });
    await spend({ accountId: seeded.current, amount: -2000, extra: { transferAccountId: seeded.cash } });
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('readyToAssign', 100_000);
    await spend({ accountId: seeded.current, amount: -30_000, extra: { transferAccountId: seeded.savings } });
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('readyToAssign', 70_000);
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
