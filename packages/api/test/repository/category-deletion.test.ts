import { inTextOrder, TRANSFER_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'vitest';
import {
  category,
  inAccount,
  seeded,
  spend,
  split,
  testApp,
} from '#test/support/review-fixes-fixtures.ts';

const byHand = async (accountId: string, extra: Record<string, unknown>) => {
  const { id } = await spend({ accountId, amount: -900, extra });
  return id;
};

const treatsInUse = async () => {
  const food = await category('Food');
  const treats = await category('Treats');
  await testApp.call('PUT', `/budget/2026-12/categories/${food.id}`, { amount: 5000 });
  await testApp.call('PUT', `/budget/2026-12/categories/${treats.id}`, { amount: 2000 });
  await testApp.call('PUT', `/budget/2026-11/categories/${treats.id}`, { amount: 1000 });
  await spend({ accountId: seeded.current, amount: -1500, extra: { categoryId: treats.id } });
  const shop = await spend({ accountId: seeded.current, amount: -1000 });
  await split(shop.id, [
    { categoryId: food.id, amount: -400 },
    { categoryId: treats.id, amount: -600 },
  ]);
  const query = 'payee ~ cake';
  await testApp.call('POST', '/rules', { name: 'Cake', query, categoryId: treats.id });
  await testApp.call('POST', '/recurring', {
    name: 'Cake box',
    frequency: 'monthly',
    categoryId: treats.id,
    query,
    amount: -999,
    anchorDate: '2026-12-03',
  });
  return { treats, food, shop };
};

const treatsMovedToFood = async ({
  food,
  shop,
}: {
  food: { id: string };
  shop: { id: string };
}) => {
  const budget = await testApp.call.body('GET', '/budget/2026-12');
  const row = budget.groups
    .flatMap((group) => group.categories)
    .find((group) => group.id === food.id);
  expect(row).toMatchObject({ assigned: 7000, activity: -2500 });
  const { groups } = await testApp.call.body('GET', '/budget/2026-11');
  expect(groups.flatMap((group) => group.categories)).toContainEqual(
    expect.objectContaining({ id: food.id, assigned: 1000 }),
  );
  const inAccountResult = await inAccount(seeded.current);
  expect(
    inAccountResult.find((tx) => tx.id === shop.id)!.splits.map((part) => part.categoryId),
  ).toEqual([food.id, food.id]);
  const rules = await testApp.call.body('GET', '/rules');
  expect(rules[0]).toMatchObject({ categoryId: food.id });
  const recurring = await testApp.call.body('GET', '/recurring');
  expect(recurring[0]).toMatchObject({ categoryId: food.id });
};

describe('deleting categories', () => {
  it('moves a category’s money, transactions, rules and schedules to another when asked', async () => {
    const { treats, food, shop } = await treatsInUse();
    expect(
      await testApp.call.status('DELETE', `/categories/${treats.id}?moveTo=${treats.id}`),
    ).toBe(400);
    expect(await testApp.call.status('DELETE', `/categories/${treats.id}?moveTo=missing`)).toBe(
      404,
    );
    expect(await testApp.call.status('DELETE', `/categories/missing?moveTo=${food.id}`)).toBe(404);
    expect(await testApp.call.status('DELETE', `/categories/${treats.id}?moveTo=${food.id}`)).toBe(
      200,
    );
    await treatsMovedToFood({ food, shop });
  });

  it('undoes splits that used a deleted category when the money isn’t moved', async () => {
    const food = await category('Food');
    const treats = await category('Treats');
    const shop = await spend({ accountId: seeded.current, amount: -1000 });
    await split(shop.id, [
      { categoryId: food.id, amount: -400 },
      { categoryId: treats.id, amount: -600 },
    ]);
    await testApp.call('DELETE', `/categories/${treats.id}`);
    const inAccountResult = await inAccount(seeded.current);
    expect(inAccountResult.find((tx) => tx.id === shop.id)).toMatchObject({
      categoryId: null,
      splits: [],
    });
  });

  it('moves a group’s money to a category outside it', async () => {
    const food = await category('Food');
    const treats = await category('Treats');
    await testApp.call('PUT', `/budget/2026-12/categories/${treats.id}`, { amount: 2000 });
    expect(
      await testApp.call.status('DELETE', `/groups/${treats.groupId}?moveTo=${treats.id}`),
    ).toBe(400);
    expect(await testApp.call.status('DELETE', `/groups/${treats.groupId}?moveTo=${food.id}`)).toBe(
      200,
    );
    const { groups } = await testApp.call.body('GET', '/budget/2026-12');
    const categories = groups.flatMap((group) => group.categories);
    expect(categories).toEqual([expect.objectContaining({ id: food.id, assigned: 2000 })]);
  });
});

describe('a category that goes from under a transaction', () => {
  it('leaves it to the rules again, though you chose the old one', async () => {
    const [old, food] = [await category('Old'), await category('Food')];
    const deleted = await byHand(seeded.current, { categoryId: old.id });
    const lostAccount = await byHand(seeded.current, {
      categoryId: TRANSFER_CATEGORY_ID,
      transferAccountId: seeded.savings,
    });
    const unsplit = await byHand(seeded.current, {});
    await split(unsplit, [
      { categoryId: old.id, amount: -400 },
      { categoryId: food.id, amount: -500 },
    ]);
    await testApp.call('DELETE', `/categories/${old.id}`);
    await testApp.call('DELETE', `/accounts/${seeded.savings}`);

    const rule = { name: 'Shop', enabled: true, query: 'payee = Supermarket', categoryId: food.id };
    const { id: ruleId } = await testApp.call.body('POST', '/rules', rule);
    await testApp.call('POST', '/rules/apply');
    const ids = [deleted, lostAccount, unsplit].toSorted(inTextOrder);
    const inCategory = async (categoryId: string) => {
      const inAccountResult = await inAccount(seeded.current);
      return inAccountResult
        .filter((tx) => tx.categoryId === categoryId)
        .map((tx) => tx.id)
        .toSorted(inTextOrder);
    };
    expect(await inCategory(food.id)).toEqual(ids);
    const fun = await category('Fun');
    await testApp.call('PATCH', `/rules/${ruleId}`, { categoryId: fun.id });
    await testApp.call('POST', '/rules/apply');
    expect(await inCategory(fun.id)).toEqual(ids);
  });
});
