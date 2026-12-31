import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { errorIn } from '#test/support/call-api.ts';
import { category, inAccount, seeded, spend, split, testApp } from '#test/support/review-fixes-fixtures.ts';

const splitShop = async () => {
  const food = await category('Food');
  const parts = [
    { categoryId: food.id, amount: -6000 },
    { categoryId: TRANSFER_CATEGORY_ID, amount: -4000, transferAccountId: seeded.cash },
  ];
  const shop = await spend({ accountId: seeded.current, amount: -10_000 });
  const reload = async () => {
    const inAccountResult = await inAccount(seeded.current);
    return inAccountResult.find((tx) => tx.id === shop.id);
  };
  return { shop, parts, food, reload };
};

describe('split parts that are transfers', () => {
  it('puts the other side of a transfer part in the other account, and takes it away when the split changes', async () => {
    const food = await category('Food');
    const shop = await spend({ accountId: seeded.current, amount: -10_000 });
    const made = await split(shop.id, [
      { categoryId: food.id, amount: -6000 },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -4000, payee: 'Cashback', transferAccountId: seeded.cash },
    ]);
    expect(made.status).toBe(200);
    expect(made.body.splits).toEqual([
      { categoryId: food.id, amount: -6000, payee: '', transferAccountId: null },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -4000, payee: 'Cashback', transferAccountId: seeded.cash },
    ]);
    const [side] = await inAccount(seeded.cash);
    expect(side).toMatchObject({
      amount: 4000,
      payee: 'Transfer',
      originalPayee: 'Cashback',
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.current,
    });

    await testApp.call('PATCH', `/transactions/${shop.id}`, { date: '2026-12-11' });
    const [first] = await inAccount(seeded.cash);
    expect(first).toMatchObject({ date: '2026-12-11' });

    await split(shop.id, [
      { categoryId: food.id, amount: -5000 },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -5000, transferAccountId: seeded.cash },
    ]);
    expect(await inAccount(seeded.cash)).toEqual<unknown>([expect.objectContaining({ amount: 5000, payee: 'Transfer' })]);

    const transferPart = (transfer: Record<string, unknown>) =>
      split(shop.id, [
        { categoryId: food.id, amount: -5000 },
        { categoryId: TRANSFER_CATEGORY_ID, amount: -5000, ...transfer },
      ]);
    expect(await transferPart({ transferAccountId: seeded.current })).toHaveProperty('status', 400);
    expect(await transferPart({ transferAccountId: 'missing' })).toHaveProperty('status', 404);
    expect(errorIn(await transferPart({}))).toContain('Choose the account');

    await testApp.call('PATCH', `/transactions/${shop.id}`, { categoryId: food.id });
    expect(await inAccount(seeded.cash)).toEqual([]);
  });

  it('undoes the split when the other side is changed, deleted, or its account goes', async () => {
    const { shop, parts, food, reload } = await splitShop();
    await split(shop.id, parts);
    const [side] = await inAccount(seeded.cash);
    await testApp.call('PATCH', `/transactions/${side!.id}`, { categoryId: food.id });
    expect(await reload()).toMatchObject({ categoryId: null, splits: [] });
    expect(await inAccount(seeded.cash)).toEqual<unknown>([expect.objectContaining({ id: side!.id, categoryId: food.id })]);
  });

  it('undoes the split when its other side is deleted', async () => {
    const { shop, parts, reload } = await splitShop();
    await split(shop.id, parts);
    const [again] = await inAccount(seeded.cash);
    expect(await testApp.call.status('DELETE', `/transactions/${again!.id}`)).toBe(200);
    expect(await reload()).toMatchObject({ categoryId: null });
  });

  it('replaces the other side when the whole becomes a transfer', async () => {
    const { shop, parts } = await splitShop();
    await split(shop.id, parts);
    await testApp.call('PATCH', `/transactions/${shop.id}`, { transferAccountId: seeded.savings });
    expect(await inAccount(seeded.cash)).toEqual([]);
    expect(await inAccount(seeded.savings)).toEqual<unknown>([expect.objectContaining({ amount: 10_000 })]);
  });

  it('takes the other side away with the split transaction', async () => {
    const { shop, parts } = await splitShop();
    await split(shop.id, parts);
    expect(await inAccount(seeded.cash)).toHaveLength(1);
    await testApp.call('DELETE', `/transactions/${shop.id}`);
    expect(await inAccount(seeded.cash)).toEqual([]);
  });

  it('undoes the split when the other account is deleted', async () => {
    const food = await category('Food');
    const parts = [
      { categoryId: food.id, amount: -6000 },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -4000, transferAccountId: seeded.cash },
    ];
    const other = await spend({ accountId: seeded.current, amount: -10_000 });
    await split(other.id, parts);
    await testApp.call('DELETE', `/accounts/${seeded.cash}`);
    const updatedInAccountResult = await inAccount(seeded.current);
    expect(updatedInAccountResult.find((tx) => tx.id === other.id)).toMatchObject({ categoryId: null, splits: [] });
  });

  it('splits a transaction that was a transfer, taking its other side away', async () => {
    const food = await category('Food');
    const shop = await spend({ accountId: seeded.current, amount: -10_000 });
    await testApp.call('PATCH', `/transactions/${shop.id}`, { transferAccountId: seeded.savings });
    await split(shop.id, [
      { categoryId: food.id, amount: -6000 },
      { categoryId: TRANSFER_CATEGORY_ID, amount: -4000, transferAccountId: seeded.cash },
    ]);
    expect(await inAccount(seeded.savings)).toEqual([]);
    expect(await inAccount(seeded.cash)).toHaveLength(1);
    const [first] = await inAccount(seeded.current);
    expect(first).toMatchObject({ categoryId: SPLIT_CATEGORY_ID, transferAccountId: null });
  });

  it('won’t change the amount of the other side alone, so the parts still add up', async () => {
    const { shop, parts, food } = await splitShop();
    await split(shop.id, parts);
    const [side] = await inAccount(seeded.cash);
    const change = (changes: Record<string, unknown>) => testApp.call('PATCH', `/transactions/${side!.id}`, changes);
    expect(errorIn(await change({ amount: 6300 }))).toContain('part of a split transaction');
    expect(errorIn(await change({ amount: 6300, transferAccountId: seeded.current }))).toContain('part of a split transaction');
    expect(await inAccount(seeded.cash)).toMatchObject([{ amount: 4000 }]);
    expect(await change({ amount: 4000, memo: 'Till' })).toHaveProperty('status', 200);
    expect(await change({ amount: 6300, categoryId: food.id })).toHaveProperty('status', 200);
    expect(await inAccount(seeded.cash)).toMatchObject([{ amount: 6300, categoryId: food.id }]);
  });

  it('lets the other side move to another account with a new amount', async () => {
    const { shop, parts, reload } = await splitShop();
    await split(shop.id, parts);
    const [side] = await inAccount(seeded.cash);
    await testApp.call('PATCH', `/transactions/${side!.id}`, { amount: 6300, transferAccountId: seeded.savings });
    expect(await inAccount(seeded.savings)).toMatchObject([{ amount: -6300 }]);
    expect(await reload()).toMatchObject({ categoryId: null, splits: [] });
  });
});
