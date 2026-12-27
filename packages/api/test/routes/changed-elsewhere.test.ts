import { CHANGED_ELSEWHERE } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { seedBudget, testApp } from '#test/support/app-fixtures.ts';

const assign = async (id: string, body: { amount: number; was?: number }) => {
  const answer = await testApp.call('PUT', `/budget/2026-12/categories/${id}`, body);
  return { status: answer.status, body: answer.body as unknown };
};

describe('assigning money when it has changed since it was seen', () => {
  it('saves over what was seen, and refuses to save over anything else', async () => {
    const { rent } = await seedBudget();
    expect(await assign(rent.id, { amount: 5000, was: 0 })).toHaveProperty('status', 200);
    expect(await assign(rent.id, { amount: 9000, was: 0 })).toEqual({
      status: 409,
      body: { error: 'It was changed to £50.00 in the meantime', code: CHANGED_ELSEWHERE },
    });
    expect(await assign(rent.id, { amount: 5000, was: 0 })).toHaveProperty('status', 200);
    expect(await assign(rent.id, { amount: 9000 })).toHaveProperty('status', 200);
  });
});

describe('changing a transaction that has changed since it was seen', () => {
  it('compares only what is being changed', async () => {
    const { rent, power, account } = await seedBudget();
    const { id } = await testApp.call.body('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-05',
      amount: -500,
      payee: 'Shop',
      note: 'Milk',
    });
    await testApp.call('PATCH', `/transactions/${id}`, { categoryId: rent.id, note: 'Bread' });
    const change = async (body: unknown) => {
      const answer = await testApp.call('PATCH', `/transactions/${id}`, body);
      return { status: answer.status, body: answer.body as unknown };
    };
    expect(
      await change({ categoryId: power.id, note: 'Eggs', was: { categoryId: null, note: 'Milk' } }),
    ).toEqual({
      status: 409,
      body: {
        error: 'These were changed in the meantime: note, category',
        code: CHANGED_ELSEWHERE,
      },
    });
    expect(await change({ categoryId: rent.id, was: { categoryId: null } })).toHaveProperty(
      'status',
      200,
    );
    expect(await change({ payee: 'Grocer', was: { payee: 'Shop' } })).toMatchObject({
      status: 200,
      body: { payee: 'Grocer', note: 'Bread', categoryId: rent.id },
    });
  });
});
