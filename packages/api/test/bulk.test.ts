import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let testApp: TestApp;
let current: string;
let cash: string;

beforeEach(async () => {
  testApp = await createTestApp();
  const account = async (name: string, type: string) =>
    (await testApp.call('POST', '/accounts', { name, type, onBudget: true, startingBalance: 0 })).body.id as string;
  current = await account('Current', 'current');
  cash = await account('Cash', 'cash');
});
afterEach(async () => {
  await testApp.close();
});

const spend = async (payee: string, extra: Record<string, unknown> = {}) =>
  (await testApp.call('POST', '/transactions', { accountId: current, date: '2026-12-10', amount: -500, payee, ...extra })).body
    .id as string;
const get = async (id: string) =>
  ((await testApp.call('GET', `/transactions?accountId=${current}`)).body.items as { id: string }[]).find((tx) => tx.id === id);

describe('bulk editing transactions', () => {
  it('gives many the same category, payee and tags, leaving the rest as they were', async () => {
    const group = (await testApp.call('POST', '/groups', { name: 'Spending' })).body.id;
    const food = (await testApp.call('POST', '/categories', { groupId: group, name: 'Food' })).body.id;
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

    expect((await testApp.call('POST', '/transactions/bulk', { ids: [first], categoryId: 'nope' })).status).toBe(404);
    expect((await testApp.call('POST', '/transactions/bulk', { ids: [], categoryId: food })).status).toBe(400);
  });

  it('skips the ones a change can’t be made to', async () => {
    const first = await spend('ATM');
    const inCash = (await testApp.call('POST', '/transactions', { accountId: cash, date: '2026-12-10', amount: -100, payee: 'Shop' })).body
      .id;
    const result = await testApp.call('POST', '/transactions/bulk', {
      ids: [first, inCash, 'gone'],
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: cash,
    });
    expect(result.body.changed).toBe(1);
    expect(result.body.skipped.map((skip: { id: string }) => skip.id)).toEqual([inCash, 'gone']);
    expect(await get(first)).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
  });

  it('deletes many, including both sides of a transfer', async () => {
    const first = await spend('ATM');
    const second = await spend('Shop');
    const keep = await spend('Keep');
    await testApp.call('PATCH', `/transactions/${first}`, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
    const otherSide = ((await testApp.call('GET', `/transactions?accountId=${cash}`)).body.items as { id: string; payee: string }[]).find(
      (tx) => tx.payee === 'Transfer',
    )?.id as string;
    const result = await testApp.call('POST', '/transactions/bulk-delete', { ids: [first, otherSide, second] });
    expect(result.status).toBe(200);
    expect(result.body.changed + result.body.skipped.length).toBe(3);
    const left = (await testApp.call('GET', '/transactions')).body.items.map((tx: { id: string }) => tx.id);
    expect(left).toContain(keep);
    expect(left).not.toContain(first);
    expect(left).not.toContain(second);
    expect(left).not.toContain(otherSide);
  });

  it('passes on errors it doesn’t expect', async () => {
    const first = await spend('ATM');
    const { transactionEdits } = testApp.repository;
    vi.spyOn(transactionEdits, 'deleteTransaction').mockRejectedValueOnce(new Error('Database gone'));
    expect((await testApp.call('POST', '/transactions/bulk-delete', { ids: [first] })).status).toBe(500);
  });
});
