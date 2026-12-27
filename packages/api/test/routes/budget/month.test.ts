import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { seedBudget, testApp } from '#test/support/app-fixtures.ts';
import { anyText } from '#test/support/matchers.ts';

const spendingAroundPower = async ({
  account,
  power,
  rent,
  games,
}: {
  account: { id: string };
  power: { id: string };
  rent: { id: string };
  games: { id: string };
}) => {
  const outside = await testApp.call.body('POST', '/accounts', {
    name: 'House',
    type: 'current',
    onBudget: false,
  });
  const add = async ({
    payee,
    amount,
    date,
    extra = {},
  }: {
    payee: string;
    amount: number;
    date: string;
    extra?: Record<string, unknown>;
  }) =>
    await testApp.call.body('POST', '/transactions', {
      accountId: account.id,
      date,
      amount,
      payee,
      categoryId: power.id,
      ...extra,
    });
  const activity = (month: string, id: string = power.id) =>
    testApp.call('GET', `/budget/${month}/categories/${id}/activity`);

  await add({ payee: 'Before the budget', amount: -100, date: '2026-11-20' });
  await add({ payee: 'Power Co', amount: -4000, date: '2026-12-05' });
  await add({ payee: 'Refund', amount: 500, date: '2026-12-09' });
  await add({ payee: 'Rent', amount: -9000, date: '2026-12-06', extra: { categoryId: rent.id } });
  await add({ payee: 'Next month', amount: -300, date: '2027-01-02' });
  await add({
    payee: 'Not on the budget',
    amount: -200,
    date: '2026-12-07',
    extra: { accountId: outside.id },
  });
  const shop = await add({ payee: 'Big shop', amount: -1000, date: '2026-12-07' });
  await testApp.call('PUT', `/transactions/${shop.id}/splits`, {
    splits: [
      { categoryId: power.id, amount: -600 },
      { categoryId: power.id, amount: -100, payee: 'Top-up' },
      { categoryId: games.id, amount: -300 },
    ],
  });
  return activity;
};

describe('budget', () => {
  it('assigns income to categories and tracks spending', async () => {
    const { rent, power, account } = await seedBudget();
    let budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget.readyToAssign).toBe(300_000);

    await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 120_000 });
    await testApp.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 10_000 });
    await testApp.call('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-05',
      amount: -4000,
      payee: 'Power Co',
      categoryId: power.id,
    });

    budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget.readyToAssign).toBe(170_000);
    expect(budget.groups[0]!.categories[1]).toMatchObject({
      assigned: 10_000,
      activity: -4000,
      available: 6000,
    });

    await testApp.call('PUT', `/budget/2026-12/categories/${power.id}`, { amount: 0 });
    budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget.groups[0]!.categories[1]).toMatchObject({ assigned: 0, available: -4000 });
  });

  it('lists the transactions a category’s activity is made of, adding up to it', async () => {
    const { rent, power, games, account } = await seedBudget();
    const activity = await spendingAroundPower({ account, power, rent, games });
    const { status, body } = await activity('2026-12');
    expect(status).toBe(200);
    const item = { id: anyText, account: 'Current', split: false };
    expect(body).toEqual([
      { ...item, date: '2026-12-09', payee: 'Refund', amount: 500 },
      { ...item, date: '2026-12-07', payee: 'Big shop', amount: -600, split: true },
      { ...item, date: '2026-12-07', payee: 'Top-up', amount: -100, split: true },
      { ...item, date: '2026-12-05', payee: 'Power Co', amount: -4000 },
    ]);
    const budget = await testApp.call.body('GET', '/budget/2026-12');
    expect(budget.groups[0]!.categories[1]!.activity).toBe(-4200);
    expect(await activity('2026-11')).toHaveProperty('body', []);
    expect(await activity('2026-12', games.id)).toHaveProperty('body.length', 1);
    expect(await activity('2026-12', 'missing')).toHaveProperty('status', 404);
  });

  it('lists a category’s transactions, split ones included', async () => {
    const { rent, power, account } = await seedBudget();
    const spend = async (payee: string, categoryId: string | null) =>
      await testApp.call.body('POST', '/transactions', {
        accountId: account.id,
        date: '2026-12-05',
        amount: -3000,
        payee,
        categoryId,
      });
    await spend('Landlord', rent.id);
    await spend('Power Co', power.id);
    const shop = await spend('Shop', null);
    await testApp.call('PUT', `/transactions/${shop.id}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1000 },
        { categoryId: power.id, amount: -2000 },
      ],
    });
    const payees = async (category: string) => {
      const query = `category = ${category} and month = 2026-12`;
      const { items } = await testApp.call.body(
        'GET',
        `/transactions?q=${encodeURIComponent(query)}`,
      );
      return items.map((item) => item.payee);
    };
    expect(await payees('Rent')).toEqual(expect.arrayContaining(['Landlord', 'Shop']));
    expect(await payees('Rent')).toHaveLength(2);
    expect(await payees('Power')).toEqual(expect.arrayContaining(['Power Co', 'Shop']));
  });

  it('reads several months at once, each as it is on its own', async () => {
    await seedBudget();
    const alone = await Promise.all(
      ['2027-01', '2026-11'].map((month) => testApp.call.body('GET', `/budget/${month}`)),
    );
    expect(await testApp.call.body('GET', '/budgets?months=2027-01,2026-11')).toEqual(alone);
    expect(await testApp.call.status('GET', '/budgets?months=2027-01,2026-13')).toBe(400);
    expect(await testApp.call.status('GET', '/budgets?months=')).toBe(400);
    const tooMany = Array.from({ length: 25 }, () => '2026-12').join(',');
    expect(await testApp.call.status('GET', `/budgets?months=${tooMany}`)).toBe(400);
  });

  it('refuses to assign to reserved or unknown categories', async () => {
    expect(
      await testApp.call.status('PUT', `/budget/2026-12/categories/${INCOME_CATEGORY_ID}`, {
        amount: 1,
      }),
    ).toBe(400);
    expect(
      await testApp.call.status('PUT', '/budget/2026-12/categories/missing', { amount: 1 }),
    ).toBe(404);
    expect(await testApp.call.status('GET', '/budget/2026-13')).toBe(400);
  });

  it('leaves off-budget accounts out of the budget', async () => {
    await testApp.call('POST', '/accounts', {
      name: 'Pension',
      type: 'savings',
      onBudget: false,
      startingBalance: 999,
    });
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('readyToAssign', 0);
  });
});
