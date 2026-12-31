import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { category, inAccount, seeded, spend, split, testApp } from '#test/support/review-fixes-fixtures.ts';

const change = (id: string, changes: Record<string, unknown>) => testApp.call('PATCH', `/transactions/${id}`, changes);

const amountsIn = async (accountId: string) => {
  const items = await inAccount(accountId);
  return items.map(({ amount }) => amount);
};

describe('making a payment a transfer', () => {
  it('to the account it already goes to keeps the other side as it is', async () => {
    const sent = await spend({ accountId: seeded.current, amount: -500, extra: { transferAccountId: seeded.cash } });
    const [before] = await inAccount(seeded.cash);
    await change(before!.id, { memo: 'Kept' });
    await change(sent.id, { transferAccountId: seeded.cash });
    expect(await inAccount(seeded.cash)).toEqual<unknown>([expect.objectContaining({ id: before!.id, memo: 'Kept', amount: 500 })]);
    expect(await inAccount(seeded.current)).toEqual<unknown>([
      expect.objectContaining({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash }),
    ]);
  });

  it('to another account takes the other side with it', async () => {
    const sent = await spend({ accountId: seeded.current, amount: -500, extra: { transferAccountId: seeded.cash } });
    await change(sent.id, { transferAccountId: seeded.savings });
    expect(await amountsIn(seeded.cash)).toEqual([]);
    expect(await amountsIn(seeded.savings)).toEqual([500]);
  });

  it('takes away its parts, and where they went', async () => {
    const food = await category('Food');
    const { id } = await spend({ accountId: seeded.current, amount: -1000 });
    await split(id, [
      { categoryId: food.id, amount: -600 },
      { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash, amount: -400 },
    ]);
    expect(await amountsIn(seeded.cash)).toEqual([400]);
    expect(await inAccount(seeded.current)).toMatchObject([{ categoryId: SPLIT_CATEGORY_ID }]);
    await change(id, { transferAccountId: seeded.savings });
    expect(await amountsIn(seeded.cash)).toEqual([]);
    expect(await amountsIn(seeded.savings)).toEqual([1000]);
    expect(await inAccount(seeded.current)).toMatchObject([{ categoryId: TRANSFER_CATEGORY_ID, splits: [] }]);
  });

  it('to the account it already goes to, with a new amount and date, changes both sides', async () => {
    const sent = await spend({ accountId: seeded.current, amount: -500, extra: { transferAccountId: seeded.cash } });
    await change(sent.id, {
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.cash,
      amount: -800,
      date: '2026-12-12',
    });
    expect(await inAccount(seeded.current)).toMatchObject([{ amount: -800, date: '2026-12-12' }]);
    expect(await inAccount(seeded.cash)).toMatchObject([{ amount: 800, date: '2026-12-12' }]);
  });
});
