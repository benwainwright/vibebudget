import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { testApp } from '#test/support/app-fixtures.ts';

describe('accounts', () => {
  it('creates accounts with a starting balance and computes balances', async () => {
    const created = await testApp.call('POST', '/accounts', {
      name: 'Joint',
      type: 'current',
      startingBalance: 12_345,
      startingDate: '2026-11-30',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      name: 'Joint',
      balance: 12_345,
      bank: null,
      currency: 'GBP',
    });
    const { items: transactions } = await testApp.call.body(
      'GET',
      `/transactions?accountId=${created.body.id}`,
    );
    expect(transactions).toEqual([
      expect.objectContaining({
        date: '2026-11-30',
        payee: 'Starting balance',
        categoryId: INCOME_CATEGORY_ID,
      }),
    ]);

    const empty = await testApp.call.body('POST', '/accounts', { name: 'Cash', type: 'cash' });
    expect(empty.balance).toBe(0);
    expect(await testApp.call.body('GET', `/transactions?accountId=${empty.id}`)).toHaveProperty(
      'items',
      [],
    );
  });

  it('updates and deletes accounts', async () => {
    const account = await testApp.call.body('POST', '/accounts', { name: 'Old', type: 'current' });
    const updated = await testApp.call('PATCH', `/accounts/${account.id}`, {
      name: 'New',
      closed: true,
    });
    expect(updated.body).toMatchObject({ name: 'New', closed: true });
    expect(await testApp.call.body('GET', '/accounts')).toHaveLength(1);
    expect(await testApp.call.status('DELETE', `/accounts/${account.id}`)).toBe(200);
    expect(await testApp.call.body('GET', '/accounts')).toEqual([]);
    expect(await testApp.call.status('PATCH', `/accounts/${account.id}`, { name: 'X' })).toBe(404);
    expect(await testApp.call.status('DELETE', `/accounts/${account.id}`)).toBe(404);
  });
});
