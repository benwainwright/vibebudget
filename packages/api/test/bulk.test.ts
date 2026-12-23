import { TRANSFER_CATEGORY_ID } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;
let t: TestApp;
let current: string;
let cash: string;

beforeEach(async () => {
  t = await createTestApp();
  const account = async (name: string, type: string) =>
    (await t.call('POST', '/accounts', { name, type, onBudget: true, startingBalance: 0 })).body.id as string;
  current = await account('Current', 'current');
  cash = await account('Cash', 'cash');
});
afterEach(async () => {
  await t.close();
});

const spend = async (payee: string, extra: Record<string, unknown> = {}) =>
  (await t.call('POST', '/transactions', { accountId: current, date: '2026-12-10', amount: -500, payee, ...extra })).body.id as string;
const get = async (id: string) =>
  ((await t.call('GET', `/transactions?accountId=${current}`)).body.items as { id: string }[]).find((tx) => tx.id === id);

describe('bulk editing transactions', () => {
  it('gives many the same category, payee and tags, leaving the rest as they were', async () => {
    const group = (await t.call('POST', '/groups', { name: 'Spending' })).body.id;
    const food = (await t.call('POST', '/categories', { groupId: group, name: 'Food' })).body.id;
    const a = await spend('TESCO 1', { tags: ['old', 'keep'], note: 'mine' });
    const b = await spend('TESCO 2');
    const other = await spend('Other');
    const edited = await t.call('POST', '/transactions/bulk', {
      ids: [a, b, a],
      categoryId: food,
      payee: ' Tesco ',
      addTags: ['Shop'],
      removeTags: ['old'],
    });
    expect(edited.body).toEqual({ changed: 2, skipped: [] });
    expect(await get(a)).toMatchObject({ payee: 'Tesco', categoryId: food, tags: ['keep', 'shop'], note: 'mine' });
    expect(await get(b)).toMatchObject({ payee: 'Tesco', categoryId: food, tags: ['shop'] });
    expect(await get(other)).toMatchObject({ payee: 'Other', categoryId: null, tags: [] });

    // Only what's given changes.
    await t.call('POST', '/transactions/bulk', { ids: [a], addTags: ['shop'] });
    expect(await get(a)).toMatchObject({ payee: 'Tesco', categoryId: food, tags: ['keep', 'shop'] });
    await t.call('POST', '/transactions/bulk', { ids: [a], removeTags: ['keep'] });
    expect(await get(a)).toMatchObject({ tags: ['shop'] });
    await t.call('POST', '/transactions/bulk', { ids: [a, b], categoryId: null });
    expect(await get(b)).toMatchObject({ categoryId: null, tags: ['shop'] });

    // A category that isn't there is refused for all, and so is nothing chosen.
    expect((await t.call('POST', '/transactions/bulk', { ids: [a], categoryId: 'nope' })).status).toBe(404);
    expect((await t.call('POST', '/transactions/bulk', { ids: [], categoryId: food })).status).toBe(400);
  });

  it('skips the ones a change can’t be made to', async () => {
    const a = await spend('ATM');
    const inCash = (await t.call('POST', '/transactions', { accountId: cash, date: '2026-12-10', amount: -100, payee: 'Shop' })).body.id;
    const result = await t.call('POST', '/transactions/bulk', {
      ids: [a, inCash, 'gone'],
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: cash,
    });
    expect(result.body.changed).toBe(1);
    expect(result.body.skipped.map((skip: { id: string }) => skip.id)).toEqual([inCash, 'gone']);
    expect(await get(a)).toMatchObject({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
  });

  it('deletes many, including both sides of a transfer', async () => {
    const a = await spend('ATM');
    const b = await spend('Shop');
    const keep = await spend('Keep');
    await t.call('PATCH', `/transactions/${a}`, { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: cash });
    const otherSide = ((await t.call('GET', `/transactions?accountId=${cash}`)).body.items as { id: string; payee: string }[]).find(
      (tx) => tx.payee === 'Transfer',
    )?.id as string;
    const result = await t.call('POST', '/transactions/bulk-delete', { ids: [a, otherSide, b] });
    expect(result.status).toBe(200);
    // Deleting one side of a transfer the app made takes the other with it.
    expect(result.body.changed + result.body.skipped.length).toBe(3);
    const left = (await t.call('GET', '/transactions')).body.items.map((tx: { id: string }) => tx.id);
    expect(left).toContain(keep);
    expect(left).not.toContain(a);
    expect(left).not.toContain(b);
    expect(left).not.toContain(otherSide);
  });

  it('passes on errors it doesn’t expect', async () => {
    const a = await spend('ATM');
    const repository = t.repository as unknown as { deleteTransaction: () => Promise<void> };
    repository.deleteTransaction = async () => {
      throw new Error('Database gone');
    };
    expect((await t.call('POST', '/transactions/bulk-delete', { ids: [a] })).status).toBe(500);
  });
});
