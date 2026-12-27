import { SPLIT_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { seed, testApp } from '#test/support/splits-fixtures.ts';

const supermarketShop = async (account: { id: string }) => {
  const shop = await testApp.call.body('POST', '/transactions', {
    accountId: account.id,
    date: '2026-12-02',
    amount: -10_000,
    payee: 'Supermarket',
  });
  expect(shop.splits).toEqual([]);
  return shop;
};

describe('split transactions', () => {
  it('splits a transaction across categories, counting each part in the budget', async () => {
    const { rent, power, account } = await seed();
    const shop = await supermarketShop(account);
    const bad = await testApp.call('PUT', `/transactions/${shop.id}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1 },
        { categoryId: power.id, amount: -2 },
      ],
    });
    expect(bad.body).toEqual({
      error: 'The parts of a split must add up to the transaction’s amount',
    });
    expect(
      await testApp.call.status('PUT', `/transactions/${shop.id}/splits`, {
        splits: [{ categoryId: rent.id, amount: -10_000 }],
      }),
    ).toBe(400);
    expect(
      await testApp.call.status('PUT', `/transactions/${shop.id}/splits`, {
        splits: [
          { categoryId: 'nope', amount: -5000 },
          { categoryId: power.id, amount: -5000 },
        ],
      }),
    ).toBe(404);
    expect(await testApp.call.status('PUT', '/transactions/missing/splits', { splits: [] })).toBe(
      404,
    );
  });

  it('counts each part towards its own category', async () => {
    const { power, games, account } = await seed();
    const shop = await supermarketShop(account);
    const split = await testApp.call('PUT', `/transactions/${shop.id}/splits`, {
      splits: [
        { categoryId: power.id, amount: -6000 },
        { categoryId: games.id, amount: -4000 },
      ],
    });
    expect(split.body).toMatchObject({
      categoryId: SPLIT_CATEGORY_ID,
      splits: [
        { categoryId: power.id, amount: -6000 },
        { categoryId: games.id, amount: -4000 },
      ],
    });
    const { items: listed } = await testApp.call.body('GET', '/transactions');
    expect(listed.find((tx) => tx.id === shop.id)!.splits).toHaveLength(2);

    const budget = await testApp.call.body('GET', '/budget/2026-12');
    const activity = Object.fromEntries(
      budget.groups.flatMap((group) =>
        group.categories.map((category) => [category.name, category.activity]),
      ),
    );
    expect(activity).toMatchObject({ Power: -6000, Games: -4000, Rent: 0 });
    expect(budget.uncategorised).toBe(0);

    const categories = await testApp.repository.payees.payeeCategories(['Supermarket']);
    expect(categories.has('supermarket')).toBe(false);
  });

  it('puts a split back together', async () => {
    const { rent, power, games, account } = await seed();
    const shop = await supermarketShop(account);
    const single = await testApp.call.body('PATCH', `/transactions/${shop.id}`, {
      categoryId: rent.id,
    });
    expect(single).toMatchObject({ categoryId: rent.id, splits: [] });
    await testApp.call('PUT', `/transactions/${shop.id}/splits`, {
      splits: [
        { categoryId: power.id, amount: -5000 },
        { categoryId: games.id, amount: -5000 },
      ],
    });
    const unsplit = await testApp.call.body('PUT', `/transactions/${shop.id}/splits`, {
      splits: [],
    });
    expect(unsplit).toMatchObject({ categoryId: null, splits: [] });
  });

  it('keeps splits adding up when amounts change or categories go', async () => {
    const { rent, power, games, account } = await seed();
    const shop = await testApp.call.body('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-02',
      amount: -10_000,
      payee: 'Supermarket',
    });
    const other = await testApp.call.body('POST', '/transactions', {
      accountId: account.id,
      date: '2026-12-03',
      amount: -2000,
      payee: 'Cafe',
    });
    await testApp.call('PUT', `/transactions/${shop.id}/splits`, {
      splits: [
        { categoryId: power.id, amount: -6000 },
        { categoryId: games.id, amount: -4000 },
      ],
    });
    await testApp.call('PUT', `/transactions/${other.id}/splits`, {
      splits: [
        { categoryId: rent.id, amount: -1000 },
        { categoryId: power.id, amount: -1000 },
      ],
    });

    expect(await testApp.call.error('PATCH', `/transactions/${shop.id}`, { amount: -9000 })).toBe(
      'Undo the split before changing the amount, so the parts still add up.',
    );
    expect(
      await testApp.call.status('PATCH', `/transactions/${shop.id}`, {
        amount: -10_000,
        memo: 'weekly shop',
      }),
    ).toBe(200);
    expect(
      await testApp.call.body('PATCH', `/transactions/${other.id}`, {
        amount: -3000,
        categoryId: rent.id,
      }),
    ).toMatchObject({
      amount: -3000,
      splits: [],
    });
    expect(await testApp.call.status('PATCH', '/transactions/missing', { amount: 1 })).toBe(404);

    await testApp.call('DELETE', `/categories/${games.id}`);
    const { items } = await testApp.call.body('GET', '/transactions');
    const after = items.find((tx) => tx.id === shop.id);
    expect(after).toMatchObject({ categoryId: null, splits: [] });
    expect(await testApp.call.body('GET', '/budget/2026-12')).toHaveProperty('uncategorised', 1);
  });
});
