import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it, vi } from 'bun:test';
import { perTest } from '#test/support/per-test.ts';
import { createTestApp } from '#test/support/test-app.ts';

const testApp = perTest(() => createTestApp());

const account = async (name: string, type: string) => {
  const { id } = await testApp.call.body('POST', '/accounts', { name, type, onBudget: true, startingBalance: 0 });
  return id;
};

const seeded = perTest(async () => {
  const current = await account('Current', 'current');
  const cash = await account('Cash', 'cash');
  return { current, cash };
});

const spend = async (payee: string, extra: Record<string, unknown> = {}) => {
  const transaction = await testApp.call.body('POST', '/transactions', {
    accountId: seeded.current,
    date: '2026-12-10',
    amount: -500,
    payee,
    ...extra,
  });
  return transaction.id;
};
const get = async (id: string) => {
  const { items } = await testApp.call.body('GET', `/transactions?accountId=${seeded.current}`);
  return (items as { id: string }[]).find((tx) => tx.id === id);
};

describe('bulk editing transactions', () => {
  it('gives many the same category, payee and tags, leaving the rest as they were', async () => {
    const { id: group } = await testApp.call.body('POST', '/groups', { name: 'Spending' });
    const { id: food } = await testApp.call.body('POST', '/categories', { groupId: group, name: 'Food' });
    const first = await spend('TESCO 1', { tags: ['old', 'keep'], note: 'mine' });
    const second = await spend('TESCO 2');
    const other = await spend('Other');
    const edited = await testApp.call('POST', '/transactions/bulk', {
      ids: [first, second, first],
      categoryId: food,
      payee: ' Tesco ',
      addTags: ['Shop'],
      removeTags: ['old'],
    });
    expect(edited.body).toEqual({ changed: 2, skipped: [] });
    expect(await get(first)).toMatchObject({ payee: 'Tesco', categoryId: food, tags: ['keep', 'shop'], note: 'mine' });
    expect(await get(second)).toMatchObject({ payee: 'Tesco', categoryId: food, tags: ['shop'] });
    expect(await get(other)).toMatchObject({ payee: 'Other', categoryId: null, tags: [] });

    await testApp.call('POST', '/transactions/bulk', { ids: [first], addTags: ['shop'] });
    expect(await get(first)).toMatchObject({ payee: 'Tesco', categoryId: food, tags: ['keep', 'shop'] });
    await testApp.call('POST', '/transactions/bulk', { ids: [first], removeTags: ['keep'] });
    expect(await get(first)).toMatchObject({ tags: ['shop'] });
    await testApp.call('POST', '/transactions/bulk', { ids: [first, second], categoryId: null });
    expect(await get(second)).toMatchObject({ categoryId: null, tags: ['shop'] });

    expect(await testApp.call.status('POST', '/transactions/bulk', { ids: [first], categoryId: 'nope' })).toBe(404);
    expect(await testApp.call.status('POST', '/transactions/bulk', { ids: [], categoryId: food })).toBe(400);
  });

  it('sets or clears the memo of many', async () => {
    const first = await spend('Shop', { memo: 'CARD 123' });
    const second = await spend('Cafe');
    await testApp.call('POST', '/transactions/bulk', { ids: [first, second], memo: ' Film night ' });
    expect(await get(first)).toMatchObject({ memo: 'Film night', payee: 'Shop' });
    expect(await get(second)).toMatchObject({ memo: 'Film night', payee: 'Cafe' });
    await testApp.call('POST', '/transactions/bulk', { ids: [first], memo: '' });
    expect(await get(first)).toMatchObject({ memo: '' });
  });

  it('skips the ones a change can’t be made to', async () => {
    const first = await spend('ATM');
    const { id: inCash } = await testApp.call.body('POST', '/transactions', {
      accountId: seeded.cash,
      date: '2026-12-10',
      amount: -100,
      payee: 'Shop',
    });
    const result = await testApp.call('POST', '/transactions/bulk', {
      ids: [first, inCash, 'gone'],
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.cash,
    });
    expect(result.body.changed).toBe(1);
    expect(result.body.skipped.map((skip) => skip.id)).toEqual([inCash, 'gone']);
    expect(await get(first)).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash });
  });

  it('deletes many, including both sides of a transfer', async () => {
    const first = await spend('ATM');
    const second = await spend('Shop');
    const keep = await spend('Keep');
    await testApp.call('PATCH', `/transactions/${first}`, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: seeded.cash });
    const { items } = await testApp.call.body('GET', `/transactions?accountId=${seeded.cash}`);
    const otherSide = (items as { id: string; payee: string }[]).find((tx) => tx.payee === 'Transfer')?.id as string;
    const result = await testApp.call('POST', '/transactions/bulk-delete', { ids: [first, otherSide, second] });
    expect(result.status).toBe(200);
    expect(result.body.changed + result.body.skipped.length).toBe(3);
    const { items: updatedItems } = await testApp.call.body('GET', '/transactions');
    const left = updatedItems.map((tx) => tx.id);
    expect(left).toContain(keep);
    expect(left).not.toContain(first);
    expect(left).not.toContain(second);
    expect(left).not.toContain(otherSide);
  });

  it('passes on errors it doesn’t expect', async () => {
    const first = await spend('ATM');
    const { transactionEdits } = testApp.repository;
    vi.spyOn(transactionEdits, 'deleteTransaction').mockRejectedValueOnce(new Error('Database gone'));
    expect(await testApp.call.status('POST', '/transactions/bulk-delete', { ids: [first] })).toBe(500);
  });
});
